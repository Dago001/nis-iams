<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\ApplicationPermission;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ApplicationAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Application::query()
            ->with(['category', 'integration', 'permissions.role'])
            ->withCount('userAccess');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('acronym', 'like', "%{$search}%")
                    ->orWhere('application_owner', 'like', "%{$search}%");
            });
        }

        if ($categoryId = $request->query('category_id')) {
            $query->where('category_id', $categoryId);
        }

        if ($status = $request->query('status')) {
            $query->where('operational_status', $status);
        }

        $perPage = min(100, max(5, (int) $request->query('per_page', 20)));
        $paginated = $query->orderBy('name')->paginate($perPage);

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
            'name' => ['required', 'string', 'max:160'],
            'acronym' => ['required', 'string', 'max:32'],
            'slug' => ['nullable', 'string', 'max:100', 'regex:/^[a-z0-9-]+$/', 'unique:applications,slug'],
            'description' => ['required', 'string', 'max:2000'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'category_id' => ['required', 'integer', 'exists:application_categories,id'],
            'application_url' => ['required', 'url', 'max:500'],
            'application_type' => ['required', 'in:web,api,mobile,desktop,internal_service'],
            'hosting_environment' => ['required', 'in:on_premise_hq,zonal_server,gov_cloud,external_managed,simulator'],
            'integration_method' => ['required', 'in:oidc,saml,api,legacy_adapter,external_controlled,local_secure_network'],
            'auth_protocol' => ['required', 'in:oidc,saml2,oauth2,api_key,mtls,legacy_adapter,none'],
            'api_base_url' => ['nullable', 'url', 'max:500'],
            'assigned_user_groups' => ['nullable', 'array'],
            'assigned_user_groups.*' => ['string', 'max:120'],
            'application_owner' => ['required', 'string', 'max:160'],
            'technical_administrator' => ['required', 'string', 'max:160'],
            'support_contact' => ['required', 'string', 'max:255'],
            'deployment_environment' => ['required', 'in:production,staging,testing,development'],
            'sso_enabled' => ['sometimes', 'boolean'],
            'is_simulator' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        // Guard: Never falsely mark an external/non-SSO application as SSO-enabled
        $canClaimSso = in_array($validated['integration_method'], ['oidc', 'saml', 'legacy_adapter'], true);
        $ssoEnabled = $canClaimSso && (bool) ($validated['sso_enabled'] ?? false);

        // Guard: Newly registered apps NEVER start as 'operational' until an actual health check passes!
        $slug = $validated['slug'] ?? Str::slug($validated['acronym'].'-'.$validated['name']);
        if (Application::query()->where('slug', $slug)->exists()) {
            $slug .= '-'.strtolower(Str::random(4));
        }

        $app = Application::query()->create(array_merge($validated, [
            'slug' => $slug,
            'acronym' => strtoupper($validated['acronym']),
            'operational_status' => 'integration_pending',
            'sso_enabled' => $ssoEnabled,
            'is_simulator' => (bool) ($validated['is_simulator'] ?? false),
            'is_active' => true,
            'registered_by' => $actor->id,
        ]));

        $this->audit->record(
            action: 'admin.application.registered',
            actor: $actor,
            resourceType: 'application',
            resourceId: $app->id,
            outcome: 'success',
            details: [
                'name' => $app->name,
                'acronym' => $app->acronym,
                'integration_method' => $app->integration_method,
            ],
            request: $request,
        );

        return response()->json(['data' => $app->load('category')], 201);
    }

    public function update(Request $request, Application $application): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:160'],
            'acronym' => ['sometimes', 'string', 'max:32'],
            'description' => ['sometimes', 'string', 'max:2000'],
            'logo_url' => ['nullable', 'string', 'max:500'],
            'category_id' => ['sometimes', 'integer', 'exists:application_categories,id'],
            'application_url' => ['sometimes', 'url', 'max:500'],
            'application_type' => ['sometimes', 'in:web,api,mobile,desktop,internal_service'],
            'hosting_environment' => ['sometimes', 'in:on_premise_hq,zonal_server,gov_cloud,external_managed,simulator'],
            'integration_method' => ['sometimes', 'in:oidc,saml,api,legacy_adapter,external_controlled,local_secure_network'],
            'auth_protocol' => ['sometimes', 'in:oidc,saml2,oauth2,api_key,mtls,legacy_adapter,none'],
            'api_base_url' => ['nullable', 'url', 'max:500'],
            'assigned_user_groups' => ['nullable', 'array'],
            'application_owner' => ['sometimes', 'string', 'max:160'],
            'technical_administrator' => ['sometimes', 'string', 'max:160'],
            'support_contact' => ['sometimes', 'string', 'max:255'],
            'deployment_environment' => ['sometimes', 'in:production,staging,testing,development'],
            'operational_status' => ['sometimes', 'in:maintenance,integration_pending,not_monitored'],
            'sso_enabled' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        if (isset($validated['acronym'])) {
            $validated['acronym'] = strtoupper($validated['acronym']);
        }

        $effectiveMethod = $validated['integration_method'] ?? $application->integration_method;
        if (isset($validated['sso_enabled']) && $validated['sso_enabled'] && ! in_array($effectiveMethod, ['oidc', 'saml', 'legacy_adapter'], true)) {
            $validated['sso_enabled'] = false;
        }

        $application->fill($validated)->save();

        $this->audit->record(
            action: 'admin.application.updated',
            actor: $actor,
            resourceType: 'application',
            resourceId: $application->id,
            outcome: 'success',
            details: ['acronym' => $application->acronym, 'changed_fields' => array_keys($validated)],
            request: $request,
        );

        return response()->json(['data' => $application->load(['category', 'integration'])]);
    }

    public function deactivate(Request $request, Application $application): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $application->update(['is_active' => false]);

        $this->audit->record(
            action: 'admin.application.deactivated',
            actor: $actor,
            resourceType: 'application',
            resourceId: $application->id,
            outcome: 'success',
            details: ['acronym' => $application->acronym],
            request: $request,
        );

        return response()->json(['data' => $application]);
    }

    public function syncAccessRules(Request $request, Application $application): JsonResponse
    {
        $validated = $request->validate([
            'rules' => ['required', 'array'],
            'rules.*.role_id' => ['nullable', 'integer', 'exists:roles,id'],
            'rules.*.directorate' => ['nullable', 'string', 'max:150'],
            'rules.*.formation' => ['nullable', 'string', 'max:150'],
            'rules.*.access_level' => ['required', 'in:launch,read,write,admin'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $application->permissions()->delete();
        foreach ($validated['rules'] as $rule) {
            ApplicationPermission::query()->create([
                'application_id' => $application->id,
                'role_id' => $rule['role_id'] ?? null,
                'directorate' => $rule['directorate'] ?? null,
                'formation' => $rule['formation'] ?? null,
                'access_level' => $rule['access_level'],
            ]);
        }

        $this->audit->record(
            action: 'admin.application.rules_updated',
            actor: $actor,
            resourceType: 'application',
            resourceId: $application->id,
            outcome: 'success',
            details: ['acronym' => $application->acronym, 'rule_count' => count($validated['rules'])],
            request: $request,
        );

        return response()->json(['data' => $application->load('permissions.role')]);
    }
}
