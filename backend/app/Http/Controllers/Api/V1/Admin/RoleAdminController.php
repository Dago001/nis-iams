<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RoleAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(): JsonResponse
    {
        $roles = Role::query()
            ->with('permissions')
            ->withCount('users')
            ->orderBy('hierarchy_level')
            ->get();

        $permissions = Permission::query()
            ->orderBy('module')
            ->orderBy('slug')
            ->get();

        return response()->json([
            'data' => [
                'roles' => $roles,
                'permissions' => $permissions,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9_]+$/', 'unique:roles,slug'],
            'description' => ['nullable', 'string', 'max:500'],
            'hierarchy_level' => ['required', 'integer', 'min:10', 'max:999'],
            'permission_ids' => ['required', 'array'],
            'permission_ids.*' => ['integer', 'exists:permissions,id'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $role = Role::query()->create([
            'name' => $validated['name'],
            'slug' => $validated['slug'] ?? Str::slug($validated['name'], '_'),
            'description' => $validated['description'] ?? null,
            'hierarchy_level' => $validated['hierarchy_level'],
            'is_system' => false,
        ]);

        $role->permissions()->sync($validated['permission_ids']);

        $this->audit->record(
            action: 'admin.role.created',
            actor: $actor,
            resourceType: 'role',
            resourceId: $role->id,
            outcome: 'success',
            details: ['slug' => $role->slug, 'permission_count' => count($validated['permission_ids'])],
            request: $request,
        );

        return response()->json(['data' => $role->load('permissions')], 201);
    }

    public function update(Request $request, Role $role): JsonResponse
    {
        if ($role->slug === 'super_admin') {
            return response()->json([
                'error' => ['code' => 'SYSTEM_ROLE_PROTECTED', 'message' => 'The Super Administrator system role cannot be modified.'],
            ], 422);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'hierarchy_level' => ['sometimes', 'integer', 'min:10', 'max:999'],
            'permission_ids' => ['sometimes', 'array'],
            'permission_ids.*' => ['integer', 'exists:permissions,id'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $role->fill(collect($validated)->except('permission_ids')->all())->save();
        if (isset($validated['permission_ids'])) {
            $role->permissions()->sync($validated['permission_ids']);
        }

        $this->audit->record(
            action: 'admin.role.updated',
            actor: $actor,
            resourceType: 'role',
            resourceId: $role->id,
            outcome: 'success',
            details: ['slug' => $role->slug, 'permissions' => $role->permissions()->pluck('slug')->all()],
            request: $request,
        );

        return response()->json(['data' => $role->load('permissions')]);
    }
}
