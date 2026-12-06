<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;
use Illuminate\Support\Facades\Http;
use Throwable;

class OidcIntegrationAdapter extends AbstractHttpIntegrationAdapter
{
    public function adapterType(): string
    {
        return 'oidc';
    }

    public function validateConnection(ApplicationIntegration $integration): array
    {
        $start = microtime(true);
        $health = $this->healthCheck($integration);
        $authConfig = is_array($integration->auth_config_encrypted) ? $integration->auth_config_encrypted : [];
        $discoveryUrl = $authConfig['issuer_discovery_url'] ?? (rtrim((string) config('nis.keycloak.base_url'), '/').'/realms/'.config('nis.keycloak.realm').'/.well-known/openid-configuration');

        try {
            $this->ssrf->assertSafeUrl($discoveryUrl, (array) ($integration->allowed_hosts ?? []));
            $oidcResponse = Http::timeout(6)->get($discoveryUrl);
            $oidcValid = $oidcResponse->successful() && isset($oidcResponse->json()['authorization_endpoint'], $oidcResponse->json()['jwks_uri']);

            $latency = (int) round((microtime(true) - $start) * 1000);
            $ok = $oidcValid && in_array($health['status'], ['operational', 'degraded'], true);

            return [
                'ok' => $ok,
                'status' => $ok ? $health['status'] : 'unavailable',
                'http_status' => $health['http_status'] ?? $oidcResponse->status(),
                'latency_ms' => $latency,
                'message' => $ok
                    ? 'OIDC discovery metadata and application health endpoint verified.'
                    : ($oidcValid ? $health['message'] : 'OIDC discovery document could not be validated.'),
                'details' => [
                    'oidc_discovery_valid' => $oidcValid,
                    'client_id' => $authConfig['client_id'] ?? null,
                    'pkce_required' => true,
                    'health_status' => $health['status'],
                ],
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'status' => 'unavailable',
                'http_status' => null,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'message' => $this->normalizeError($e)['message'],
                'details' => ['oidc_discovery_valid' => false],
            ];
        }
    }
}
