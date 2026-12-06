<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;
use App\Services\SsrfProtectionService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Throwable;

abstract class AbstractHttpIntegrationAdapter implements IntegrationAdapterInterface
{
    public function __construct(
        protected readonly SsrfProtectionService $ssrf,
    ) {}

    public function healthCheck(ApplicationIntegration $integration): array
    {
        $url = $integration->health_check_url ?: $integration->endpoint_url;
        if (! $url) {
            return [
                'status' => 'not_monitored',
                'http_status' => null,
                'latency_ms' => 0,
                'message' => 'No health check URL configured.',
            ];
        }

        $start = microtime(true);
        try {
            $this->ssrf->assertSafeUrl($url, (array) ($integration->allowed_hosts ?? []));
            $response = Http::timeout(max(2, min($integration->timeout_seconds, 15)))
                ->withHeaders($this->buildAuthHeaders($integration))
                ->acceptJson()
                ->get($url);

            $latency = (int) round((microtime(true) - $start) * 1000);
            $body = $response->json();

            if ($response->successful()) {
                $reportedState = is_array($body) ? strtolower((string) ($body['status'] ?? 'operational')) : 'operational';
                if (in_array($reportedState, ['maintenance', 'degraded'], true)) {
                    return [
                        'status' => $reportedState,
                        'http_status' => $response->status(),
                        'latency_ms' => $latency,
                        'message' => is_array($body) && isset($body['message']) ? (string) $body['message'] : "Application reported {$reportedState} state.",
                    ];
                }

                return [
                    'status' => $latency > 3000 ? 'degraded' : 'operational',
                    'http_status' => $response->status(),
                    'latency_ms' => $latency,
                    'message' => $latency > 3000 ? 'Health endpoint responded slowly (>3000ms).' : 'Health endpoint responded normally.',
                ];
            }

            if ($response->status() === 503) {
                return [
                    'status' => 'maintenance',
                    'http_status' => 503,
                    'latency_ms' => $latency,
                    'message' => 'Application returned HTTP 503 Service Unavailable / Maintenance.',
                ];
            }

            return [
                'status' => $response->status() >= 500 ? 'unavailable' : 'degraded',
                'http_status' => $response->status(),
                'latency_ms' => $latency,
                'message' => "Health endpoint returned HTTP {$response->status()}.",
            ];
        } catch (Throwable $e) {
            $normalized = $this->normalizeError($e);

            return [
                'status' => 'unavailable',
                'http_status' => null,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'message' => $normalized['message'],
            ];
        }
    }

    public function executeRequest(
        ApplicationIntegration $integration,
        string $method,
        string $path,
        array $payload = [],
        ?string $idempotencyKey = null,
    ): array {
        $method = strtoupper($method);
        $targetUrl = rtrim($integration->endpoint_url, '/').'/'.ltrim($path, '/');

        // Only retry idempotent HTTP methods OR calls carrying an explicit idempotency key.
        $isRetryable = in_array($method, ['GET', 'HEAD', 'OPTIONS', 'PUT'], true) || $idempotencyKey !== null;
        $maxAttempts = $isRetryable ? max(1, min($integration->retry_max_attempts, 5)) : 1;
        $backoffMs = max(100, min($integration->retry_backoff_ms, 5000));

        $start = microtime(true);
        $attempts = 0;

        try {
            $this->ssrf->assertSafeUrl($targetUrl, (array) ($integration->allowed_hosts ?? []));
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'http_status' => null,
                'latency_ms' => 0,
                'data' => null,
                'error' => $this->normalizeError($e)['message'],
                'attempts' => 0,
            ];
        }

        $lastError = '';
        $lastStatus = null;

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            $attempts = $attempt;
            try {
                $headers = $this->buildAuthHeaders($integration);
                if ($idempotencyKey !== null) {
                    $headers['Idempotency-Key'] = $idempotencyKey;
                }

                $client = Http::timeout(max(2, min($integration->timeout_seconds, 30)))
                    ->withHeaders($headers)
                    ->acceptJson();

                $response = match ($method) {
                    'GET' => $client->get($targetUrl, $payload),
                    'POST' => $client->post($targetUrl, $payload),
                    'PUT' => $client->put($targetUrl, $payload),
                    'PATCH' => $client->patch($targetUrl, $payload),
                    'DELETE' => $client->delete($targetUrl, $payload),
                    default => $client->get($targetUrl, $payload),
                };

                $lastStatus = $response->status();
                if ($response->successful()) {
                    return [
                        'ok' => true,
                        'http_status' => $response->status(),
                        'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                        'data' => $response->json() ?? $response->body(),
                        'error' => null,
                        'attempts' => $attempts,
                    ];
                }

                $lastError = "Upstream returned HTTP {$response->status()}.";
                if ($response->status() < 500 && $response->status() !== 429) {
                    break; // Do not retry 4xx client errors (except 429)
                }
            } catch (Throwable $e) {
                $normalized = $this->normalizeError($e);
                $lastError = $normalized['message'];
                if (! $normalized['retryable']) {
                    break;
                }
            }

            if ($attempt < $maxAttempts) {
                usleep($backoffMs * (2 ** ($attempt - 1)) * 1000);
            }
        }

        return [
            'ok' => false,
            'http_status' => $lastStatus,
            'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            'data' => null,
            'error' => $lastError !== '' ? $lastError : 'Integration request failed.',
            'attempts' => $attempts,
        ];
    }

    public function normalizeError(Throwable $exception): array
    {
        if ($exception instanceof ConnectionException) {
            return [
                'code' => 'UPSTREAM_UNREACHABLE',
                'message' => 'Target application endpoint could not be reached within the configured timeout.',
                'retryable' => true,
            ];
        }

        if ($exception instanceof \InvalidArgumentException) {
            return [
                'code' => 'SECURITY_POLICY_BLOCKED',
                'message' => $exception->getMessage(),
                'retryable' => false,
            ];
        }

        return [
            'code' => 'INTEGRATION_ERROR',
            'message' => 'Integration request encountered an error while communicating with the target system.',
            'retryable' => false,
        ];
    }

    public function statusReport(ApplicationIntegration $integration): array
    {
        return [
            'adapter_type' => $this->adapterType(),
            'endpoint_url' => $integration->endpoint_url,
            'health_check_url' => $integration->health_check_url,
            'circuit_state' => $integration->circuit_state,
            'consecutive_failures' => $integration->consecutive_failures,
            'last_tested_at' => $integration->last_tested_at?->toIso8601String(),
            'last_test_status' => $integration->last_test_status,
            'last_test_message' => $integration->last_test_message,
            'is_enabled' => $integration->is_enabled,
        ];
    }

    /**
     * Attach credential headers securely from encrypted credential references.
     *
     * @return array<string, string>
     */
    protected function buildAuthHeaders(ApplicationIntegration $integration): array
    {
        $headers = [
            'X-NIS-IAMS-Source' => 'NIS-IAMS-Integration-Engine',
        ];

        $apiKeyCred = $integration->credentials()
            ->where('credential_type', 'api_key')
            ->first();

        if ($apiKeyCred && $apiKeyCred->encrypted_secret) {
            $headers['Authorization'] = 'Bearer '.$apiKeyCred->encrypted_secret;
        }

        return $headers;
    }
}
