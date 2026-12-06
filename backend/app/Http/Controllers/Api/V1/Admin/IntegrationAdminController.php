<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\ApplicationIntegration;
use App\Models\IntegrationCredentialReference;
use App\Models\IntegrationEvent;
use App\Models\User;
use App\Services\AuditService;
use App\Services\Integration\IntegrationEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class IntegrationAdminController extends Controller
{
    public function __construct(
        private readonly IntegrationEngineService $engine,
        private readonly AuditService $audit,
    ) {}

    public function index(): JsonResponse
    {
        $records = ApplicationIntegration::query()
            ->with([
                'application.category',
                'credentials:id,integration_id,credential_name,credential_type,vault_reference,last_rotated_at,expires_at',
            ])
            ->withCount(['events as failed_events_24h' => function ($q): void {
                $q->whereIn('status', ['failed', 'dead_letter'])
                    ->where('created_at', '>=', now()->subDay());
            }])
            ->orderByDesc('updated_at')
            ->get();

        $integrations = [];
        foreach ($records as $int) {
            $integrations[] = [
                'id' => $int->id,
                'application_id' => $int->application_id,
                'application' => $int->application,
                'adapter_type' => $int->adapter_type,
                'endpoint_url' => $int->endpoint_url,
                'health_check_url' => $int->health_check_url,
                'safe_auth_config' => $int->safeAuthConfig(),
                'timeout_seconds' => $int->timeout_seconds,
                'retry_max_attempts' => $int->retry_max_attempts,
                'retry_backoff_ms' => $int->retry_backoff_ms,
                'rate_limit_per_minute' => $int->rate_limit_per_minute,
                'health_check_interval_seconds' => $int->health_check_interval_seconds,
                'allowed_hosts' => $int->allowed_hosts ?? [],
                'circuit_state' => $int->circuit_state,
                'consecutive_failures' => $int->consecutive_failures,
                'last_tested_at' => $int->last_tested_at?->toIso8601String(),
                'last_test_status' => $int->last_test_status,
                'last_test_message' => $int->last_test_message,
                'is_enabled' => $int->is_enabled,
                'credentials' => $int->credentials,
                'failed_events_24h' => $int->failed_events_24h,
            ];
        }

        return response()->json(['data' => $integrations]);
    }

    public function upsert(Request $request, Application $application): JsonResponse
    {
        $validated = $request->validate([
            'adapter_type' => ['required', 'in:oidc,saml,rest_api,legacy_adapter'],
            'endpoint_url' => ['required', 'url', 'max:500'],
            'health_check_url' => ['nullable', 'url', 'max:500'],
            'auth_config' => ['nullable', 'array'],
            'timeout_seconds' => ['sometimes', 'integer', 'min:2', 'max:30'],
            'retry_max_attempts' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'retry_backoff_ms' => ['sometimes', 'integer', 'min:100', 'max:5000'],
            'rate_limit_per_minute' => ['sometimes', 'integer', 'min:10', 'max:10000'],
            'health_check_interval_seconds' => ['sometimes', 'integer', 'min:30', 'max:3600'],
            'allowed_hosts' => ['nullable', 'array'],
            'allowed_hosts.*' => ['string', 'max:255'],
            'is_enabled' => ['sometimes', 'boolean'],
        ]);

        // Enforce SSRF protection before persisting integration endpoints
        try {
            $allowed = $validated['allowed_hosts'] ?? [];
            $this->engine->validateEndpointSecurity($validated['endpoint_url'], $allowed);
            if (! empty($validated['health_check_url'])) {
                $this->engine->validateEndpointSecurity($validated['health_check_url'], $allowed);
            }
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'error' => ['code' => 'SSRF_POLICY_VIOLATION', 'message' => $e->getMessage()],
            ], 422);
        }

        /** @var User $actor */
        $actor = $request->user();

        $integration = ApplicationIntegration::query()->updateOrCreate(
            ['application_id' => $application->id],
            [
                'adapter_type' => $validated['adapter_type'],
                'endpoint_url' => $validated['endpoint_url'],
                'health_check_url' => $validated['health_check_url'] ?? null,
                'auth_config_encrypted' => $validated['auth_config'] ?? null,
                'timeout_seconds' => $validated['timeout_seconds'] ?? 10,
                'retry_max_attempts' => $validated['retry_max_attempts'] ?? 3,
                'retry_backoff_ms' => $validated['retry_backoff_ms'] ?? 500,
                'rate_limit_per_minute' => $validated['rate_limit_per_minute'] ?? 120,
                'health_check_interval_seconds' => $validated['health_check_interval_seconds'] ?? 60,
                'allowed_hosts' => $validated['allowed_hosts'] ?? [],
                'is_enabled' => $validated['is_enabled'] ?? true,
            ]
        );

        $this->audit->record(
            action: 'admin.integration.configured',
            actor: $actor,
            resourceType: 'application_integration',
            resourceId: $integration->id,
            outcome: 'success',
            details: [
                'application_acronym' => $application->acronym,
                'adapter_type' => $integration->adapter_type,
                'endpoint_url' => $integration->endpoint_url,
            ],
            request: $request,
        );

        return response()->json(['data' => $integration->load('application')]);
    }

    public function storeCredential(Request $request, ApplicationIntegration $integration): JsonResponse
    {
        $validated = $request->validate([
            'credential_name' => ['required', 'string', 'max:120'],
            'credential_type' => ['required', 'in:client_secret,api_key,certificate,webhook_secret'],
            'vault_reference' => ['nullable', 'string', 'max:255'],
            'secret_value' => ['required', 'string', 'min:8', 'max:4096'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        $cred = IntegrationCredentialReference::query()->updateOrCreate(
            [
                'integration_id' => $integration->id,
                'credential_name' => $validated['credential_name'],
            ],
            [
                'credential_type' => $validated['credential_type'],
                'vault_reference' => $validated['vault_reference'] ?? null,
                'encrypted_secret' => $validated['secret_value'],
                'last_rotated_at' => now()->utc(),
                'expires_at' => $validated['expires_at'] ?? null,
                'created_by' => $actor->id,
            ]
        );

        $this->audit->record(
            action: 'admin.integration.credential_rotated',
            actor: $actor,
            resourceType: 'integration_credential',
            resourceId: $cred->id,
            outcome: 'success',
            details: [
                'integration_id' => $integration->id,
                'credential_name' => $cred->credential_name,
                'credential_type' => $cred->credential_type,
            ],
            request: $request,
        );

        // Secret value is NEVER returned in API response
        return response()->json([
            'data' => [
                'id' => $cred->id,
                'credential_name' => $cred->credential_name,
                'credential_type' => $cred->credential_type,
                'vault_reference' => $cred->vault_reference,
                'last_rotated_at' => $cred->last_rotated_at?->toIso8601String(),
                'expires_at' => $cred->expires_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function testConnection(Request $request, ApplicationIntegration $integration): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $result = $this->engine->testIntegration($integration->load('application'));

        $this->audit->record(
            action: 'admin.integration.tested',
            actor: $actor,
            resourceType: 'application_integration',
            resourceId: $integration->id,
            outcome: $result['ok'] ? 'success' : 'failure',
            details: [
                'status' => $result['status'],
                'http_status' => $result['http_status'],
                'latency_ms' => $result['latency_ms'],
                'correlation_id' => $result['correlation_id'],
            ],
            request: $request,
        );

        return response()->json(['data' => $result]);
    }

    public function events(Request $request): JsonResponse
    {
        $query = IntegrationEvent::query()->with('integration.application:id,name,acronym');

        if ($integrationId = $request->query('integration_id')) {
            $query->where('integration_id', $integrationId);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $events = $query->orderByDesc('created_at')->limit(100)->get();

        return response()->json(['data' => $events]);
    }
}
