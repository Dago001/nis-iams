<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\RecentlyAccessedApplication;
use App\Models\User;
use App\Models\UserFavourite;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalApplicationController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    /**
     * List applications the authenticated officer is authorized to access, with server-side search & filters.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $query = Application::query()
            ->with(['category'])
            ->where('is_active', true);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('acronym', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($category = $request->query('category')) {
            $query->whereHas('category', fn ($q) => $q->where('slug', $category)->orWhere('id', $category));
        }

        if ($status = $request->query('status')) {
            $query->where('operational_status', $status);
        }

        if ($method = $request->query('integration_method')) {
            $query->where('integration_method', $method);
        }

        $favouriteIds = $user->favourites()->pluck('application_id')->all();

        $apps = $query->orderBy('name')->get()
            ->filter(fn (Application $app) => $user->canAccessApplication($app))
            ->values();

        return response()->json([
            'data' => $apps->map(fn (Application $app) => $this->formatApp($app, $favouriteIds))->values(),
            'meta' => [
                'total' => $apps->count(),
            ],
        ]);
    }

    /**
     * Retrieve detailed metadata for a single authorized application (403 if unauthorized).
     */
    public function show(Request $request, Application $application): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->canAccessApplication($application) && ! $user->hasPermission('applications.manage')) {
            $this->audit->record(
                action: 'application.view.denied',
                actor: $user,
                resourceType: 'application',
                resourceId: $application->id,
                outcome: 'denied',
                details: ['acronym' => $application->acronym],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'APPLICATION_ACCESS_DENIED',
                    'message' => 'You are not authorised to view or access this application.',
                ],
            ], 403);
        }

        $application->load(['category', 'healthChecks' => fn ($q) => $q->limit(10)]);
        $favouriteIds = $user->favourites()->pluck('application_id')->all();

        return response()->json([
            'data' => array_merge($this->formatApp($application, $favouriteIds), [
                'application_type' => $application->application_type,
                'hosting_environment' => $application->hosting_environment,
                'deployment_environment' => $application->deployment_environment,
                'application_owner' => $application->application_owner,
                'technical_administrator' => $application->technical_administrator,
                'support_contact' => $application->support_contact,
                'assigned_user_groups' => $application->assigned_user_groups ?? [],
                'recent_health_checks' => $application->healthChecks->map(fn ($hc) => [
                    'status' => $hc->status,
                    'http_status_code' => $hc->http_status_code,
                    'response_time_ms' => $hc->response_time_ms,
                    'error_message' => $hc->error_message,
                    'checked_at' => $hc->checked_at->toIso8601String(),
                ]),
            ]),
        ]);
    }

    /**
     * Authorize and audit launching a connected NIS application.
     * Never falsifies SSO: explicitly declares whether OIDC/SAML SSO is enabled or separate login applies.
     */
    public function launch(Request $request, Application $application): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->canAccessApplication($application)) {
            $this->audit->record(
                action: 'application.launch.denied',
                actor: $user,
                resourceType: 'application',
                resourceId: $application->id,
                outcome: 'denied',
                details: ['acronym' => $application->acronym],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'APPLICATION_ACCESS_DENIED',
                    'message' => 'You are not authorised to launch this application. Request access through your Directorate Administrator.',
                ],
            ], 403);
        }

        $existing = RecentlyAccessedApplication::query()
            ->where('user_id', $user->id)
            ->where('application_id', $application->id)
            ->first();

        if ($existing) {
            $existing->update([
                'accessed_at' => now()->utc(),
                'access_count' => $existing->access_count + 1,
                'last_ip' => $request->ip(),
            ]);
        } else {
            RecentlyAccessedApplication::query()->create([
                'user_id' => $user->id,
                'application_id' => $application->id,
                'accessed_at' => now()->utc(),
                'access_count' => 1,
                'last_ip' => $request->ip(),
            ]);
        }

        $this->audit->record(
            action: 'application.launched',
            actor: $user,
            resourceType: 'application',
            resourceId: $application->id,
            outcome: 'success',
            details: [
                'acronym' => $application->acronym,
                'integration_method' => $application->integration_method,
                'sso_enabled' => $application->sso_enabled,
            ],
            request: $request,
        );

        $launchUrl = $application->application_url;
        if ($application->sso_enabled && $application->integration_method === 'oidc' && $user->service_number !== '') {
            $separator = str_contains($launchUrl, '?') ? '&' : '?';
            $launchUrl .= $separator.'login_hint='.rawurlencode($user->service_number);
        }

        return response()->json([
            'data' => [
                'application_id' => $application->id,
                'acronym' => $application->acronym,
                'launch_url' => $launchUrl,
                'integration_method' => $application->integration_method,
                'auth_protocol' => $application->auth_protocol,
                'sso_enabled' => $application->sso_enabled,
                'is_simulator' => $application->is_simulator,
                'notice' => $application->sso_enabled
                    ? 'Federated Single Sign-On is enabled via Keycloak OIDC/SAML.'
                    : 'Controlled portal launch: this application does not yet support central SSO and will require its own authentication.',
            ],
        ]);
    }

    public function addFavourite(Request $request, Application $application): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if (! $user->canAccessApplication($application)) {
            return response()->json([
                'error' => ['code' => 'FORBIDDEN', 'message' => 'Cannot favourite an unauthorised application.'],
            ], 403);
        }

        UserFavourite::query()->firstOrCreate([
            'user_id' => $user->id,
            'application_id' => $application->id,
        ]);

        return response()->json(['data' => ['is_favourite' => true, 'application_id' => $application->id]]);
    }

    public function removeFavourite(Request $request, Application $application): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        UserFavourite::query()
            ->where('user_id', $user->id)
            ->where('application_id', $application->id)
            ->delete();

        return response()->json(['data' => ['is_favourite' => false, 'application_id' => $application->id]]);
    }

    public function favourites(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $favouriteIds = $user->favourites()->pluck('application_id')->all();

        $apps = Application::query()
            ->with('category')
            ->where('is_active', true)
            ->whereIn('id', $favouriteIds)
            ->orderBy('name')
            ->get()
            ->filter(fn (Application $app) => $user->canAccessApplication($app))
            ->values();

        return response()->json([
            'data' => $apps->map(fn (Application $app) => $this->formatApp($app, $favouriteIds))->values(),
        ]);
    }

    public function recent(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $favouriteIds = $user->favourites()->pluck('application_id')->all();

        $records = $user->recentlyAccessed()
            ->with('application.category')
            ->orderByDesc('accessed_at')
            ->limit(25)
            ->get()
            ->filter(fn ($r) => $r->application && $r->application->is_active && $user->canAccessApplication($r->application))
            ->values();

        return response()->json([
            'data' => $records->map(fn ($r) => array_merge(
                $this->formatApp($r->application, $favouriteIds),
                [
                    'accessed_at' => $r->accessed_at->toIso8601String(),
                    'access_count' => $r->access_count,
                ]
            ))->values(),
        ]);
    }

    /**
     * @param  list<int>  $favouriteIds
     * @return array<string, mixed>
     */
    private function formatApp(Application $app, array $favouriteIds): array
    {
        return [
            'id' => $app->id,
            'name' => $app->name,
            'acronym' => $app->acronym,
            'slug' => $app->slug,
            'description' => $app->description,
            'logo_url' => $app->logo_url,
            'category' => $app->category ? [
                'id' => $app->category->id,
                'slug' => $app->category->slug,
                'name' => $app->category->name,
                'icon' => $app->category->icon,
            ] : null,
            'application_url' => $app->application_url,
            'integration_method' => $app->integration_method,
            'auth_protocol' => $app->auth_protocol,
            'operational_status' => $app->operational_status,
            'sso_enabled' => $app->sso_enabled,
            'is_simulator' => $app->is_simulator,
            'last_health_check_at' => $app->last_health_check_at?->toIso8601String(),
            'last_response_time_ms' => $app->last_response_time_ms,
            'is_favourite' => in_array($app->id, $favouriteIds, true),
        ];
    }
}
