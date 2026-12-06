<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use App\Models\UserApplicationAccess;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class UserAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = User::query()->with(['roles'])->withCount(['applicationAccess', 'userSessions as active_sessions_count' => function ($q): void {
            $q->whereNull('revoked_at')->where('expires_at', '>', now());
        }]);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('service_number', 'like', "%{$search}%")
                    ->orWhere('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('directorate', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($directorate = $request->query('directorate')) {
            $query->where('directorate', $directorate);
        }

        if ($role = $request->query('role')) {
            $query->whereHas('roles', fn ($q) => $q->where('slug', $role));
        }

        $perPage = min(100, max(5, (int) $request->query('per_page', 15)));
        $paginated = $query->orderBy('service_number')->paginate($perPage);

        return response()->json([
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_number' => ['required', 'string', 'min:5', 'max:40', 'regex:/^[A-Za-z0-9\/_-]+$/', 'unique:users,service_number'],
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:191', 'unique:users,email'],
            'directorate' => ['required', 'string', 'max:150'],
            'formation' => ['required', 'string', 'max:150'],
            'rank' => ['required', 'string', 'max:120'],
            'staff_classification' => ['nullable', 'string', 'max:80'],
            'role_ids' => ['required', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'exists:roles,id'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        // Escalation guard: only super_admin may grant super_admin role
        $superAdminRoleId = Role::query()->where('slug', 'super_admin')->value('id');
        if ($superAdminRoleId && in_array($superAdminRoleId, $validated['role_ids'], true) && ! $actor->hasRole('super_admin')) {
            return response()->json([
                'error' => ['code' => 'PRIVILEGE_ESCALATION_DENIED', 'message' => 'Only a Super Administrator may assign the Super Administrator role.'],
            ], 403);
        }

        $user = DB::transaction(function () use ($validated, $actor): User {
            $created = User::query()->create([
                'service_number' => strtoupper(trim($validated['service_number'])),
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'email' => strtolower($validated['email']),
                'directorate' => $validated['directorate'],
                'formation' => $validated['formation'],
                'rank' => $validated['rank'],
                'staff_classification' => $validated['staff_classification'] ?? 'Commissioned Officer',
                'status' => 'active',
                'authoritative_source' => 'admin_provisioned_pending_kc_sync',
            ]);

            $syncPayload = [];
            foreach ($validated['role_ids'] as $roleId) {
                $syncPayload[$roleId] = ['assigned_by' => $actor->id, 'assigned_at' => now()->utc()];
            }
            $created->roles()->sync($syncPayload);

            return $created->load('roles');
        });

        $this->audit->record(
            action: 'admin.user.created',
            actor: $actor,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: [
                'service_number' => $user->service_number,
                'roles' => $user->roles->pluck('slug')->all(),
            ],
            request: $request,
        );

        return response()->json(['data' => $user], 201);
    }

    public function show(User $user): JsonResponse
    {
        $user->load([
            'roles',
            'applicationAccess.application.category',
            'recentlyAccessed' => fn ($q) => $q->with('application')->orderByDesc('accessed_at')->limit(15),
        ]);

        return response()->json(['data' => $user]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'string', 'max:100'],
            'last_name' => ['sometimes', 'string', 'max:100'],
            'email' => ['sometimes', 'email', 'max:191', Rule::unique('users', 'email')->ignore($user->id)],
            'directorate' => ['sometimes', 'string', 'max:150'],
            'formation' => ['sometimes', 'string', 'max:150'],
            'rank' => ['sometimes', 'string', 'max:120'],
            'staff_classification' => ['sometimes', 'string', 'max:80'],
            'role_ids' => ['sometimes', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'exists:roles,id'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        if (isset($validated['role_ids'])) {
            $superAdminRoleId = Role::query()->where('slug', 'super_admin')->value('id');
            if ($superAdminRoleId && in_array($superAdminRoleId, $validated['role_ids'], true) && ! $actor->hasRole('super_admin')) {
                return response()->json([
                    'error' => ['code' => 'PRIVILEGE_ESCALATION_DENIED', 'message' => 'Only a Super Administrator may assign the Super Administrator role.'],
                ], 403);
            }
        }

        $previousRoles = $user->roles()->pluck('slug')->all();

        DB::transaction(function () use ($user, $validated, $actor): void {
            $user->fill(collect($validated)->except('role_ids')->all())->save();

            if (isset($validated['role_ids'])) {
                $syncPayload = [];
                foreach ($validated['role_ids'] as $roleId) {
                    $syncPayload[$roleId] = ['assigned_by' => $actor->id, 'assigned_at' => now()->utc()];
                }
                $user->roles()->sync($syncPayload);
            }
        });

        $user->load('roles');

        $this->audit->record(
            action: 'admin.user.updated',
            actor: $actor,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: [
                'service_number' => $user->service_number,
                'previous_roles' => $previousRoles,
                'new_roles' => $user->roles->pluck('slug')->all(),
            ],
            request: $request,
        );

        return response()->json(['data' => $user]);
    }

    public function suspend(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        if ($actor->id === $user->id) {
            return response()->json([
                'error' => ['code' => 'SELF_SUSPEND_BLOCKED', 'message' => 'You cannot suspend your own administrative account.'],
            ], 422);
        }

        DB::transaction(function () use ($user, $validated, $actor): void {
            $user->forceFill([
                'status' => 'suspended',
                'suspended_at' => now()->utc(),
                'suspended_reason' => $validated['reason'],
            ])->save();

            // Immediately revoke all active sessions on account suspension
            $user->userSessions()
                ->whereNull('revoked_at')
                ->update([
                    'revoked_at' => now()->utc(),
                    'revoked_by' => $actor->id,
                ]);
        });

        $this->audit->record(
            action: 'admin.user.suspended',
            actor: $actor,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: ['service_number' => $user->service_number, 'reason' => $validated['reason']],
            request: $request,
        );

        return response()->json(['data' => $user->fresh('roles')]);
    }

    public function reactivate(Request $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $user->forceFill([
            'status' => 'active',
            'suspended_at' => null,
            'suspended_reason' => null,
        ])->save();

        $this->audit->record(
            action: 'admin.user.reactivated',
            actor: $actor,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: ['service_number' => $user->service_number],
            request: $request,
        );

        return response()->json(['data' => $user->fresh('roles')]);
    }

    public function revokeSessions(Request $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $revokedCount = $user->userSessions()
            ->whereNull('revoked_at')
            ->update([
                'revoked_at' => now()->utc(),
                'revoked_by' => $actor->id,
            ]);

        $this->audit->record(
            action: 'admin.user.sessions_revoked',
            actor: $actor,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: ['service_number' => $user->service_number, 'revoked_sessions' => $revokedCount],
            request: $request,
        );

        return response()->json([
            'data' => [
                'user_id' => $user->id,
                'revoked_sessions' => $revokedCount,
            ],
        ]);
    }

    public function assignApplication(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'application_id' => ['required', 'integer', 'exists:applications,id'],
            'access_level' => ['required', 'in:launch,read,write,admin'],
            'expires_at' => ['nullable', 'date', 'after:now'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $assignment = UserApplicationAccess::query()->updateOrCreate(
            ['user_id' => $user->id, 'application_id' => $validated['application_id']],
            [
                'access_level' => $validated['access_level'],
                'granted_by' => $actor->id,
                'granted_at' => now()->utc(),
                'expires_at' => $validated['expires_at'] ?? null,
                'is_active' => true,
                'notes' => $validated['notes'] ?? null,
            ]
        );

        $this->audit->record(
            action: 'admin.access.assigned',
            actor: $actor,
            resourceType: 'user_application_access',
            resourceId: $assignment->id,
            outcome: 'success',
            details: [
                'target_service_number' => $user->service_number,
                'application_id' => $validated['application_id'],
                'access_level' => $validated['access_level'],
            ],
            request: $request,
        );

        return response()->json(['data' => $assignment->load('application')], 201);
    }

    public function revokeApplication(Request $request, User $user, int $applicationId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        UserApplicationAccess::query()
            ->where('user_id', $user->id)
            ->where('application_id', $applicationId)
            ->delete();

        $this->audit->record(
            action: 'admin.access.revoked',
            actor: $actor,
            resourceType: 'user_application_access',
            resourceId: "{$user->id}:{$applicationId}",
            outcome: 'success',
            details: ['target_service_number' => $user->service_number, 'application_id' => $applicationId],
            request: $request,
        );

        return response()->json(['data' => ['revoked' => true]]);
    }
}
