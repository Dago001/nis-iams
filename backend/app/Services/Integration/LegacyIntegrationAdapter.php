<?php

namespace App\Services\Integration;

use App\Models\ApplicationIntegration;

class LegacyIntegrationAdapter extends AbstractHttpIntegrationAdapter
{
    public function adapterType(): string
    {
        return 'legacy_adapter';
    }

    public function validateConnection(ApplicationIntegration $integration): array
    {
        $health = $this->healthCheck($integration);
        $authConfig = is_array($integration->auth_config_encrypted) ? $integration->auth_config_encrypted : [];
        $adapterMode = (string) ($authConfig['legacy_mode'] ?? 'controlled_portal_launch');

        // Explicitly distinguish genuine header-assertion gateway adapter vs non-SSO launch
        $isGatewayAdapterConfigured = $adapterMode === 'apisix_signed_header_assertion' && ! empty($authConfig['assertion_public_key_id']);

        return [
            'ok' => in_array($health['status'], ['operational', 'degraded'], true),
            'status' => $health['status'],
            'http_status' => $health['http_status'],
            'latency_ms' => $health['latency_ms'],
            'message' => $isGatewayAdapterConfigured
                ? 'Legacy application reachable via signed APISIX header-assertion adapter.'
                : 'Legacy application reachable (SSO NOT enabled — requires separate application login until migrated to OIDC/SAML).',
            'details' => [
                'legacy_mode' => $adapterMode,
                'sso_enabled' => $isGatewayAdapterConfigured,
                'migration_recommendation' => 'Upgrade target application to OpenID Connect (Authorization Code + PKCE) with Keycloak.',
            ],
        ];
    }
}
