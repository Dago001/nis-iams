<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class KeycloakAuthService
{
    public function realmUrl(): string
    {
        $base = rtrim((string) config('nis.keycloak.base_url'), '/');
        $realm = (string) config('nis.keycloak.realm');

        return "{$base}/realms/{$realm}";
    }

    public function publicRealmUrl(): string
    {
        $base = rtrim((string) config('nis.keycloak.public_url'), '/');
        $realm = (string) config('nis.keycloak.realm');

        return "{$base}/realms/{$realm}";
    }

    /**
     * Build Authorization Code + PKCE redirect URL for Keycloak SSO.
     */
    public function buildAuthorizationUrl(string $redirectUri, string $state, string $nonce, string $codeChallenge): string
    {
        $params = http_build_query([
            'client_id' => config('nis.keycloak.client_id'),
            'response_type' => 'code',
            'scope' => 'openid profile email',
            'redirect_uri' => $redirectUri,
            'state' => $state,
            'nonce' => $nonce,
            'code_challenge' => $codeChallenge,
            'code_challenge_method' => 'S256',
        ]);

        return $this->publicRealmUrl().'/protocol/openid-connect/auth?'.$params;
    }

    /**
     * Exchange OIDC Authorization Code + PKCE code_verifier for tokens from Keycloak.
     *
     * @return array<string, mixed>
     */
    public function exchangeAuthorizationCode(string $code, string $redirectUri, string $codeVerifier): array
    {
        $response = Http::asForm()
            ->timeout(10)
            ->post($this->realmUrl().'/protocol/openid-connect/token', [
                'grant_type' => 'authorization_code',
                'client_id' => config('nis.keycloak.client_id'),
                'code' => $code,
                'redirect_uri' => $redirectUri,
                'code_verifier' => $codeVerifier,
            ]);

        if (! $response->successful()) {
            throw new RuntimeException('Unable to complete Keycloak authorization code exchange.');
        }

        return (array) $response->json();
    }

    private bool $lastAuthTransportFailed = false;

    public function wasLastAuthTransportFailure(): bool
    {
        return $this->lastAuthTransportFailed;
    }

    /**
     * Authenticate an officer directly via Keycloak OIDC token endpoint using NIS Service No + Password.
     * Password is verified by Keycloak and never stored in NIS-IAMS.
     *
     * @return array<string, mixed>|null
     */
    public function authenticateWithServiceNumber(string $serviceNumber, string $password): ?array
    {
        $this->lastAuthTransportFailed = false;
        $tokenEndpoint = $this->realmUrl().'/protocol/openid-connect/token';

        try {
            $response = Http::asForm()
                ->timeout(8)
                ->post($tokenEndpoint, [
                    'grant_type' => 'password',
                    'client_id' => config('nis.keycloak.client_id'),
                    'username' => $serviceNumber,
                    'password' => $password,
                    'scope' => 'openid profile email',
                ]);

            if ($response->serverError() || $response->status() === 404) {
                $this->lastAuthTransportFailed = true;
                Log::warning('Keycloak token endpoint returned unexpected status during authentication', [
                    'endpoint' => $tokenEndpoint,
                    'status' => $response->status(),
                ]);

                return null;
            }

            if (! $response->successful()) {
                return null;
            }

            return (array) $response->json();
        } catch (Throwable $e) {
            $this->lastAuthTransportFailed = true;
            Log::warning('Keycloak token endpoint unreachable during authentication', [
                'endpoint' => $tokenEndpoint,
                'error' => $e->getMessage(),
            ]);

            return null;
        }
    }

    /**
     * Verify a Keycloak RS256 JWT (access or ID token) against Keycloak's JWKS keys,
     * validating signature, issuer, expiry, and optional nonce.
     * Automatically refreshes cached JWKS once if Keycloak rotated signing keys.
     *
     * @return array<string, mixed>
     */
    public function verifyJwt(string $jwt, ?string $expectedNonce = null): array
    {
        JWT::$leeway = 15;

        try {
            $keys = JWK::parseKeySet($this->fetchJwks(false));
            $decoded = (array) JWT::decode($jwt, $keys);
        } catch (Throwable) {
            // Signing keys may have rotated (or Keycloak realm was re-imported); refresh JWKS once and retry.
            $keys = JWK::parseKeySet($this->fetchJwks(true));
            $decoded = (array) JWT::decode($jwt, $keys);
        }

        $validIssuers = [
            $this->realmUrl(),
            $this->publicRealmUrl(),
        ];
        if (! isset($decoded['iss']) || ! in_array($decoded['iss'], $validIssuers, true)) {
            throw new RuntimeException('Invalid token issuer claim.');
        }

        if ($expectedNonce !== null && (($decoded['nonce'] ?? null) !== $expectedNonce)) {
            throw new RuntimeException('OIDC nonce verification failed.');
        }

        return $decoded;
    }

    /**
     * Synchronize officer identity reference from verified Keycloak token claims into MySQL.
     *
     * @param  array<string, mixed>  $claims
     */
    public function syncUserFromClaims(array $claims): User
    {
        $serviceNumber = strtoupper((string) ($claims['service_number'] ?? $claims['preferred_username'] ?? ''));
        $sub = (string) ($claims['sub'] ?? '');

        if ($serviceNumber === '') {
            throw new RuntimeException('Keycloak token missing authoritative service_number claim.');
        }

        $user = User::query()
            ->where('keycloak_sub', $sub)
            ->orWhere('service_number', $serviceNumber)
            ->first();

        $attributes = [
            'keycloak_sub' => $sub !== '' ? $sub : ($user ? $user->keycloak_sub : null),
            'service_number' => $serviceNumber,
            'first_name' => (string) ($claims['given_name'] ?? ($user ? $user->first_name : 'NIS')),
            'last_name' => (string) ($claims['family_name'] ?? ($user ? $user->last_name : 'Officer')),
            'email' => (string) ($claims['email'] ?? ($user ? $user->email : strtolower(str_replace('/', '.', $serviceNumber)).'@immigration.gov.ng')),
            'directorate' => (string) ($claims['directorate'] ?? ($user ? $user->directorate : 'General Administration')),
            'formation' => (string) ($claims['formation'] ?? ($user ? $user->formation : 'Service Headquarters, Abuja')),
            'rank' => (string) ($claims['rank'] ?? ($user ? $user->rank : 'Officer')),
            'authoritative_source' => 'keycloak_nis_directory',
            'last_synced_at' => now()->utc(),
        ];

        if ($user) {
            $user->fill($attributes)->save();
        } else {
            $user = User::query()->create(array_merge($attributes, [
                'status' => 'active',
                'preferred_timezone' => 'Africa/Lagos',
            ]));
        }

        // Sync mapped realm roles if present in claims
        $tokenRoles = $claims['roles'] ?? ($claims['realm_access']->roles ?? []);
        if (is_array($tokenRoles) && count($tokenRoles) > 0) {
            $roleIds = Role::query()->whereIn('slug', $tokenRoles)->pluck('id')->all();
            if (count($roleIds) > 0) {
                $user->roles()->syncWithoutDetaching($roleIds);
            }
        } elseif ($user->roles()->count() === 0) {
            $defaultRole = Role::query()->where('slug', 'standard_officer')->first();
            if ($defaultRole) {
                $user->roles()->syncWithoutDetaching([$defaultRole->id]);
            }
        }

        return $user->load('roles.permissions');
    }

    /**
     * Check live Keycloak health endpoint for monitoring dashboard.
     *
     * @return array{status: string, latency_ms: int, issuer: string}
     */
    public function checkHealth(): array
    {
        $start = microtime(true);
        try {
            $response = Http::timeout(5)->get($this->realmUrl().'/.well-known/openid-configuration');
            $latency = (int) round((microtime(true) - $start) * 1000);

            return [
                'status' => $response->successful() ? 'operational' : 'degraded',
                'latency_ms' => $latency,
                'issuer' => $this->publicRealmUrl(),
            ];
        } catch (Throwable) {
            return [
                'status' => 'unavailable',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'issuer' => $this->publicRealmUrl(),
            ];
        }
    }

    /**
     * Fetch and cache Keycloak JWKS keys.
     *
     * @return array<string, mixed>
     */
    private function fetchJwks(bool $forceRefresh = false): array
    {
        $cacheKey = 'nis_iams_keycloak_jwks_'.md5($this->realmUrl());
        $ttl = (int) config('nis.keycloak.jwks_cache_ttl', 3600);

        if ($forceRefresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember($cacheKey, $ttl, function (): array {
            $response = Http::timeout(8)->get($this->realmUrl().'/protocol/openid-connect/certs');
            if (! $response->successful()) {
                throw new RuntimeException('Unable to retrieve Keycloak JWKS signing keys.');
            }

            return (array) $response->json();
        });
    }
}
