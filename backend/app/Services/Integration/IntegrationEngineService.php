<?php

namespace App\Services\Integration;

use App\Models\Application;
use App\Models\ApplicationHealthCheck;
use App\Models\ApplicationIntegration;
use App\Models\IntegrationEvent;
use App\Models\Notification;
use App\Services\SsrfProtectionService;
use Illuminate\Support\Str;
use InvalidArgumentException;

class IntegrationEngineService
{
    public function __construct(
        private readonly SsrfProtectionService $ssrf,
        private readonly OidcIntegrationAdapter $oidcAdapter,
        private readonly SamlIntegrationAdapter $samlAdapter,
        private readonly RestApiIntegrationAdapter $restAdapter,
        private readonly LegacyIntegrationAdapter $legacyAdapter,
    ) {}

    public function resolveAdapter(string $adapterType): IntegrationAdapterInterface
    {
        return match ($adapterType) {
            'oidc' => $this->oidcAdapter,
            'saml' => $this->samlAdapter,
            'rest_api' => $this->restAdapter,
            'legacy_adapter' => $this->legacyAdapter,
            default => throw new InvalidArgumentException("Unsupported integration adapter type: {$adapterType}"),
        };
    }

    /**
     * Validate URL against SSRF policy before saving an integration.
     *
     * @param  list<string>  $allowedHosts
     */
    public function validateEndpointSecurity(string $url, array $allowedHosts = []): void
    {
        $this->ssrf->assertSafeUrl($url, $allowedHosts);
    }

    /**
     * Run a real connection test via the configured adapter, persist an IntegrationEvent,
     * update circuit-breaker state, and update Application operational status truthfully.
     *
     * @return array<string, mixed>
     */
    public function testIntegration(ApplicationIntegration $integration): array
    {
        $adapter = $this->resolveAdapter($integration->adapter_type);
        $correlationId = (string) Str::uuid();
        $result = $adapter->validateConnection($integration);

        $integration->last_tested_at = now()->utc();
        $integration->last_test_status = $result['ok'] ? 'passed' : 'failed';
        $integration->last_test_message = Str::limit((string) $result['message'], 490);

        if ($result['ok']) {
            $integration->consecutive_failures = 0;
            $integration->circuit_state = 'closed';
        } else {
            $integration->consecutive_failures++;
            if ($integration->consecutive_failures >= 3) {
                $integration->circuit_state = 'open';
            }
        }
        $integration->save();

        $event = IntegrationEvent::query()->create([
            'integration_id' => $integration->id,
            'correlation_id' => $correlationId,
            'event_type' => 'connection.validate',
            'direction' => 'outbound',
            'status' => $result['ok'] ? 'succeeded' : 'failed',
            'attempts' => 1,
            'max_attempts' => 1,
            'http_status' => $result['http_status'],
            'latency_ms' => $result['latency_ms'],
            'payload_summary' => $result['details'],
            'error_message' => $result['ok'] ? null : $result['message'],
            'processed_at' => now()->utc(),
        ]);

        // Also update the parent application's real health check record
        $application = $integration->application;
        if ($application) {
            $this->recordHealthOutcome(
                $application,
                $result['status'],
                $result['http_status'],
                $result['latency_ms'],
                $result['ok'] ? null : $result['message'],
            );
        }

        return array_merge($result, [
            'correlation_id' => $correlationId,
            'event_id' => $event->id,
            'circuit_state' => $integration->circuit_state,
        ]);
    }

    /**
     * Execute a scheduled or manual health check for an application.
     */
    public function runHealthCheck(Application $application): ApplicationHealthCheck
    {
        $integration = $application->integration;
        if (! $integration || ! $integration->is_enabled) {
            return $this->recordHealthOutcome(
                $application,
                $application->operational_status === 'integration_pending' ? 'integration_pending' : 'not_monitored',
                null,
                null,
                'Application has no active health-check integration configured.'
            );
        }

        $adapter = $this->resolveAdapter($integration->adapter_type);
        $check = $adapter->healthCheck($integration);

        if ($check['status'] === 'unavailable') {
            $integration->consecutive_failures++;
            if ($integration->consecutive_failures >= 3) {
                $integration->circuit_state = 'open';
            }
        } elseif ($check['status'] === 'operational') {
            $integration->consecutive_failures = 0;
            $integration->circuit_state = 'closed';
        }
        $integration->save();

        IntegrationEvent::query()->create([
            'integration_id' => $integration->id,
            'correlation_id' => (string) Str::uuid(),
            'event_type' => 'health.check',
            'direction' => 'health_check',
            'status' => in_array($check['status'], ['operational', 'degraded', 'maintenance'], true) ? 'succeeded' : 'failed',
            'attempts' => 1,
            'max_attempts' => 1,
            'http_status' => $check['http_status'],
            'latency_ms' => $check['latency_ms'],
            'payload_summary' => ['status' => $check['status']],
            'error_message' => $check['status'] === 'operational' ? null : $check['message'],
            'processed_at' => now()->utc(),
        ]);

        return $this->recordHealthOutcome(
            $application,
            $check['status'],
            $check['http_status'],
            $check['latency_ms'],
            $check['status'] === 'operational' ? null : $check['message']
        );
    }

    /**
     * Execute an idempotent outbound API request through the configured integration adapter.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function executeApiCall(
        ApplicationIntegration $integration,
        string $method,
        string $path,
        array $payload = [],
        ?string $idempotencyKey = null,
    ): array {
        // Idempotency duplicate protection
        if ($idempotencyKey !== null) {
            $existing = IntegrationEvent::query()
                ->where('idempotency_key', $idempotencyKey)
                ->where('status', 'succeeded')
                ->first();

            if ($existing) {
                return [
                    'ok' => true,
                    'duplicate_replayed' => true,
                    'correlation_id' => $existing->correlation_id,
                    'http_status' => $existing->http_status,
                    'latency_ms' => 0,
                    'data' => $existing->payload_summary,
                    'error' => null,
                ];
            }
        }

        if ($integration->circuit_state === 'open') {
            return [
                'ok' => false,
                'duplicate_replayed' => false,
                'correlation_id' => (string) Str::uuid(),
                'http_status' => 503,
                'latency_ms' => 0,
                'data' => null,
                'error' => 'Integration circuit breaker is OPEN due to repeated upstream failures.',
            ];
        }

        $correlationId = (string) Str::uuid();
        $adapter = $this->resolveAdapter($integration->adapter_type);
        $result = $adapter->executeRequest($integration, $method, $path, $payload, $idempotencyKey);

        $eventStatus = $result['ok']
            ? 'succeeded'
            : ($result['attempts'] >= $integration->retry_max_attempts ? 'dead_letter' : 'failed');

        IntegrationEvent::query()->create([
            'integration_id' => $integration->id,
            'correlation_id' => $correlationId,
            'idempotency_key' => $idempotencyKey,
            'event_type' => sprintf('api.%s', strtolower($method)),
            'direction' => 'outbound',
            'status' => $eventStatus,
            'attempts' => max(1, $result['attempts']),
            'max_attempts' => $integration->retry_max_attempts,
            'http_status' => $result['http_status'],
            'latency_ms' => $result['latency_ms'],
            'payload_summary' => ['path' => $path, 'method' => strtoupper($method)],
            'error_message' => $result['error'],
            'processed_at' => now()->utc(),
        ]);

        return array_merge($result, [
            'correlation_id' => $correlationId,
            'duplicate_replayed' => false,
        ]);
    }

    private function recordHealthOutcome(
        Application $application,
        string $status,
        ?int $httpStatus,
        ?int $latencyMs,
        ?string $errorMessage,
    ): ApplicationHealthCheck {
        $previousStatus = $application->operational_status;

        $check = ApplicationHealthCheck::query()->create([
            'application_id' => $application->id,
            'status' => $status,
            'http_status_code' => $httpStatus,
            'response_time_ms' => $latencyMs,
            'error_message' => $errorMessage ? Str::limit($errorMessage, 490) : null,
            'checked_at' => now()->utc(),
        ]);

        $application->update([
            'operational_status' => $status,
            'last_health_check_at' => $check->checked_at,
            'last_health_status' => $status,
            'last_response_time_ms' => $latencyMs,
        ]);

        // Emit restricted operational outage notification when transitioning into unavailable state
        if ($status === 'unavailable' && $previousStatus !== 'unavailable') {
            Notification::query()->create([
                'user_id' => null,
                'type' => 'outage',
                'severity' => 'critical',
                'title' => "Application Outage Detected: {$application->acronym}",
                'message' => "{$application->name} failed health monitoring ({$errorMessage}). Please inspect integration telemetry.",
                'metadata' => [
                    'application_id' => $application->id,
                    'acronym' => $application->acronym,
                    'http_status' => $httpStatus,
                ],
                'required_permission' => 'monitoring.view',
            ]);
        }

        return $check;
    }
}
