<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;

class RestApiIntegrationAdapter extends AbstractHttpIntegrationAdapter
{
    public function adapterType(): string
    {
        return 'rest_api';
    }

    public function validateConnection(ApplicationIntegration $integration): array
    {
        $health = $this->healthCheck($integration);
        $ok = in_array($health['status'], ['operational', 'degraded'], true);

        return [
            'ok' => $ok,
            'status' => $health['status'],
            'http_status' => $health['http_status'],
            'latency_ms' => $health['latency_ms'],
            'message' => $health['message'],
            'details' => [
                'protocol' => 'REST/HTTPS',
                'rate_limit_per_minute' => $integration->rate_limit_per_minute,
                'timeout_seconds' => $integration->timeout_seconds,
            ],
        ];
    }

    /**
     * Verify HMAC-SHA256 signature on inbound integration webhooks.
     */
    public function verifyWebhookSignature(string $rawPayload, string $providedSignature, string $secret): bool
    {
        $expected = hash_hmac('sha256', $rawPayload, $secret);
        $normalized = str_starts_with($providedSignature, 'sha256=')
            ? substr($providedSignature, 7)
            : $providedSignature;

        return hash_equals($expected, $normalized);
    }
}
