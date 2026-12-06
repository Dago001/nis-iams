<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;
use Illuminate\Support\Facades\Http;
use Throwable;

class SamlIntegrationAdapter extends AbstractHttpIntegrationAdapter
{
    public function adapterType(): string
    {
        return 'saml';
    }

    public function validateConnection(ApplicationIntegration $integration): array
    {
        $start = microtime(true);
        $health = $this->healthCheck($integration);
        $authConfig = is_array($integration->auth_config_encrypted) ? $integration->auth_config_encrypted : [];
        $metadataUrl = $authConfig['saml_metadata_url'] ?? null;

        $metadataValid = false;
        if (is_string($metadataUrl) && $metadataUrl !== '') {
            try {
                $this->ssrf->assertSafeUrl($metadataUrl, (array) ($integration->allowed_hosts ?? []));
                $res = Http::timeout(6)->get($metadataUrl);
                $metadataValid = $res->successful() && str_contains($res->body(), 'EntityDescriptor');
            } catch (Throwable) {
                $metadataValid = false;
            }
        }

        $ok = in_array($health['status'], ['operational', 'degraded'], true) && ($metadataUrl === null || $metadataValid);

        return [
            'ok' => $ok,
            'status' => $ok ? $health['status'] : ($metadataUrl === null ? 'integration_pending' : 'unavailable'),
            'http_status' => $health['http_status'],
            'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            'message' => $ok
                ? 'SAML 2.0 Service Provider configuration and health endpoint verified.'
                : 'SAML 2.0 metadata or target endpoint verification failed.',
            'details' => [
                'entity_id' => $authConfig['entity_id'] ?? null,
                'acs_url' => $authConfig['acs_url'] ?? null,
                'metadata_verified' => $metadataValid,
            ],
        ];
    }
}
