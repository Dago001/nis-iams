<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserSession;
use App\Services\AuditService;
use App\Services\KeycloakAuthService;
use App\Services\TotpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;
use Throwable;

class AuthController extends Controller
{
    public function __construct(
        private readonly KeycloakAuthService $keycloak,
        private readonly TotpService $totp,
        private readonly AuditService $audit,
    ) {}

    public function oidcConfig(): JsonResponse
    {
        return response()->json([
            'data' => [
                'provider' => 'keycloak',
                'realm' => config('nis.keycloak.realm'),
                'issuer' => $this->keycloak->publicRealmUrl(),
                'client_id' => config('nis.keycloak.client_id'),
                'authorization_endpoint' => $this->keycloak->publicRealmUrl().'/protocol/openid-connect/auth',
                'end_session_endpoint' => $this->keycloak->publicRealmUrl().'/protocol/openid-connect/logout',
                'pkce_required' => true,
                'identifier_label' => 'Service No',
            ],
        ]);
    }

    /**
     * Authenticate officer using 5-digit Service No + Password verified via Keycloak OIDC.
     * Supports TOTP MFA verification step and lockout protection against brute force.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'service_number' => ['required', 'string', 'regex:/^\d{5}$/'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
        ], [
            'service_number.regex' => 'Service No must be exactly 5 digits (0-9, no letters allowed).',
        ]);

        $serviceNumber = trim($validated['service_number']);
        $throttleKey = 'nis_login:'.sha1($serviceNumber.'|'.$request->ip());
        $maxAttempts = (int) config('nis.security.max_login_attempts', 5);
        $lockoutSeconds = (int) config('nis.security.lockout_minutes', 15) * 60;

        if (RateLimiter::tooManyAttempts($throttleKey, $maxAttempts)) {
            $retryAfter = RateLimiter::availableIn($throttleKey);
            $this->audit->record(
                action: 'auth.login.locked',
                actorServiceNumberOverride: $serviceNumber,
                outcome: 'denied',
                details: ['retry_after_seconds' => $retryAfter],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'TOO_MANY_ATTEMPTS',
                    'message' => "Too many unsuccessful sign-in attempts. Please wait {$retryAfter} seconds before trying again.",
                    'retry_after' => $retryAfter,
                ],
            ], 429);
        }

        $user = null;
        $keycloakSessionId = null;

        // 1. Primary path: Verify credentials against Keycloak Identity Provider
        $kcTokens = $this->keycloak->authenticateWithServiceNumber($serviceNumber, $validated['password']);
        if ($kcTokens && isset($kcTokens['access_token'])) {
            try {
                $claims = $this->keycloak->verifyJwt((string) $kcTokens['access_token']);
                $user = $this->keycloak->syncUserFromClaims($claims);
                $keycloakSessionId = isset($claims['sid']) ? (string) $claims['sid'] : null;
            } catch (Throwable) {
                $user = null;
            }
        }

        // 2. Controlled testing environment fallback (ONLY when APP_ENV=testing so Pest tests run deterministically offline)
        if (! $user && app()->environment('testing')) {
            $candidate = User::query()->with('roles.permissions')->where('service_number', $serviceNumber)->first();
            if ($candidate && $candidate->password && Hash::check($validated['password'], $candidate->password)) {
                $user = $candidate;
            }
        }

        // If Keycloak itself is unreachable or misconfigured, report 503 without triggering brute-force lockout
        if (! $user && ! app()->environment('testing') && $this->keycloak->wasLastAuthTransportFailure()) {
            return response()->json([
                'error' => [
                    'code' => 'IDENTITY_PROVIDER_UNAVAILABLE',
                    'message' => 'Authentication service (Keycloak) is unreachable or still starting up. Verify KEYCLOAK_BASE_URL and ensure Keycloak is running, then retry.',
                ],
            ], 503);
        }

        // Never disclose whether a Service No exists through public error messages!
        if (! $user) {
            RateLimiter::hit($throttleKey, $lockoutSeconds);
            $this->audit->record(
                action: 'auth.login.failed',
                actorServiceNumberOverride: $serviceNumber,
                outcome: 'failure',
                details: ['reason' => 'invalid_credentials'],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'INVALID_CREDENTIALS',
                    'message' => 'Invalid Service No or password.',
                ],
            ], 401);
        }

        if (! $user->isActive()) {
            $this->audit->record(
                action: 'auth.login.blocked_inactive',
                actor: $user,
                outcome: 'denied',
                details: ['status' => $user->status],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'ACCOUNT_INACTIVE',
                    'message' => 'Unable to complete sign-in. Contact NIS ICT Support for assistance.',
                ],
            ], 403);
        }

        RateLimiter::clear($throttleKey);

        // If user has TOTP MFA enabled, issue a short-lived MFA challenge token before opening session
        if ($user->mfa_enabled && $user->mfa_secret_encrypted) {
            $challengeToken = Str::random(64);
            Cache::put("nis_mfa_challenge:{$challengeToken}", [
                'user_id' => $user->id,
                'keycloak_session_id' => $keycloakSessionId,
                'ip' => $request->ip(),
            ], now()->addMinutes(5));

            $this->audit->record(
                action: 'auth.mfa.challenged',
                actor: $user,
                outcome: 'success',
                details: ['method' => 'totp'],
                request: $request,
            );

            return response()->json([
                'data' => [
                    'mfa_required' => true,
                    'challenge_token' => $challengeToken,
                    'mfa_method' => 'totp',
                    'message' => 'Enter the 6-digit verification code from your authenticator app.',
                ],
            ]);
        }

        return $this->issueAuthenticatedResponse($user, $request, $keycloakSessionId, false);
    }

    /**
     * Exchange Keycloak OIDC Authorization Code + PKCE verifier for a verified NIS-IAMS session.
     */
    public function oidcCallback(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:2048'],
            'redirect_uri' => ['required', 'url', 'max:500'],
            'code_verifier' => ['required', 'string', 'min:43', 'max:128'],
            'nonce' => ['nullable', 'string', 'max:128'],
        ]);

        try {
            $tokens = $this->keycloak->exchangeAuthorizationCode(
                $validated['code'],
                $validated['redirect_uri'],
                $validated['code_verifier'],
            );

            $tokenToVerify = (string) ($tokens['id_token'] ?? $tokens['access_token'] ?? '');
            $claims = $this->keycloak->verifyJwt($tokenToVerify, $validated['nonce'] ?? null);
            $accessClaims = isset($tokens['access_token'])
                ? $this->keycloak->verifyJwt((string) $tokens['access_token'])
                : $claims;

            $mergedClaims = array_merge($claims, [
                'roles' => $accessClaims['roles'] ?? ($claims['roles'] ?? []),
                'service_number' => $accessClaims['service_number'] ?? ($claims['service_number'] ?? ($claims['preferred_username'] ?? '')),
            ]);

            $user = $this->keycloak->syncUserFromClaims($mergedClaims);
            if (! $user->isActive()) {
                return response()->json([
                    'error' => [
                        'code' => 'ACCOUNT_INACTIVE',
                        'message' => 'Your officer account is suspended or inactive.',
                    ],
                ], 403);
            }

            $kcSid = isset($accessClaims['sid']) ? (string) $accessClaims['sid'] : null;

            return $this->issueAuthenticatedResponse($user, $request, $kcSid, true);
        } catch (Throwable $e) {
            $this->audit->record(
                action: 'auth.oidc.callback_failed',
                outcome: 'failure',
                details: ['error' => 'oidc_exchange_failed'],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'OIDC_AUTHENTICATION_FAILED',
                    'message' => 'Central identity authentication could not be verified. Please try signing in again.',
                ],
            ], 401);
        }
    }

    /**
     * Verify 6-digit TOTP MFA challenge code to complete sign-in.
     */
    public function verifyMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'challenge_token' => ['required', 'string', 'max:128'],
            'code' => ['required', 'string', 'regex:/^\d{6}$/'],
        ]);

        $challengeKey = 'nis_mfa_challenge:'.$validated['challenge_token'];
        $challenge = Cache::get($challengeKey);
        if (! is_array($challenge) || empty($challenge['user_id'])) {
            return response()->json([
                'error' => [
                    'code' => 'MFA_CHALLENGE_EXPIRED',
                    'message' => 'Your MFA verification challenge has expired. Please sign in again.',
                ],
            ], 401);
        }

        $user = User::query()->with('roles.permissions')->find($challenge['user_id']);
        if (! $user || ! $user->mfa_secret_encrypted) {
            return response()->json([
                'error' => ['code' => 'MFA_INVALID', 'message' => 'Invalid MFA verification state.'],
            ], 401);
        }

        $secret = Crypt::decryptString($user->mfa_secret_encrypted);
        if (! $this->totp->verifyCode($secret, $validated['code'])) {
            $this->audit->record(
                action: 'auth.mfa.failed',
                actor: $user,
                outcome: 'failure',
                details: ['method' => 'totp'],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'INVALID_MFA_CODE',
                    'message' => 'The verification code is invalid or expired. Please try again.',
                ],
            ], 422);
        }

        Cache::forget($challengeKey);
        $user->forceFill(['mfa_verified_at' => now()->utc()])->saveQuietly();

        return $this->issueAuthenticatedResponse(
            $user,
            $request,
            is_string($challenge['keycloak_session_id'] ?? null) ? $challenge['keycloak_session_id'] : null,
            true
        );
    }

    /**
     * Start TOTP MFA enrollment for the authenticated officer.
     */
    public function enrollMfa(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $secret = $this->totp->generateSecret();
        Cache::put("nis_mfa_setup:{$user->id}", Crypt::encryptString($secret), now()->addMinutes(15));

        return response()->json([
            'data' => [
                'secret' => $secret,
                'provisioning_uri' => $this->totp->getProvisioningUri($user->service_number, $secret),
                'algorithm' => 'SHA1',
                'digits' => 6,
                'period' => 30,
            ],
        ]);
    }

    /**
     * Confirm TOTP MFA enrollment using a live 6-digit authenticator code.
     */
    public function confirmMfaEnrollment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'regex:/^\d{6}$/'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $encryptedPending = Cache::get("nis_mfa_setup:{$user->id}");
        if (! is_string($encryptedPending)) {
            return response()->json([
                'error' => ['code' => 'MFA_SETUP_EXPIRED', 'message' => 'MFA enrollment session expired. Please restart enrollment.'],
            ], 422);
        }

        $secret = Crypt::decryptString($encryptedPending);
        if (! $this->totp->verifyCode($secret, $validated['code'])) {
            return response()->json([
                'error' => ['code' => 'INVALID_MFA_CODE', 'message' => 'Verification code did not match. Ensure device time is synchronized.'],
            ], 422);
        }

        $user->forceFill([
            'mfa_enabled' => true,
            'mfa_secret_encrypted' => $encryptedPending,
            'mfa_verified_at' => now()->utc(),
        ])->save();

        Cache::forget("nis_mfa_setup:{$user->id}");

        $this->audit->record(
            action: 'auth.mfa.enrolled',
            actor: $user,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            request: $request,
        );

        return response()->json([
            'data' => [
                'mfa_enabled' => true,
                'message' => 'Multi-Factor Authentication (TOTP) is now active on your account.',
            ],
        ]);
    }

    /**
     * Step-up re-authentication for high-privilege administrative actions.
     */
    public function reauthenticate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string', 'min:8', 'max:128'],
            'totp_code' => ['nullable', 'string', 'regex:/^\d{6}$/'],
        ]);

        /** @var User $user */
        $user = $request->user();
        /** @var UserSession $session */
        $session = $request->attributes->get('nis_session');

        $kcTokens = $this->keycloak->authenticateWithServiceNumber($user->service_number, $validated['password']);
        $verified = $kcTokens !== null;

        if (! $verified && app()->environment('testing') && $user->password) {
            $verified = Hash::check($validated['password'], $user->password);
        }

        if (! $verified) {
            $this->audit->record(
                action: 'auth.reauthenticate.failed',
                actor: $user,
                outcome: 'failure',
                request: $request,
            );

            return response()->json([
                'error' => ['code' => 'REAUTH_FAILED', 'message' => 'Re-authentication failed. Please verify your credentials.'],
            ], 401);
        }

        $session->forceFill(['reauthenticated_at' => now()->utc()])->save();

        $this->audit->record(
            action: 'auth.reauthenticate.success',
            actor: $user,
            outcome: 'success',
            request: $request,
        );

        return response()->json([
            'data' => [
                'reauthenticated' => true,
                'valid_until' => now()->utc()->addMinutes((int) config('nis.security.reauth_window_minutes', 10))->toIso8601String(),
            ],
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var UserSession $session */
        $session = $request->attributes->get('nis_session');

        return response()->json([
            'data' => [
                'user' => $this->formatUser($user),
                'session' => [
                    'id' => $session->id,
                    'mfa_verified' => $session->mfa_verified,
                    'reauthenticated' => $session->hasRecentReauthentication(),
                    'last_activity_at' => $session->last_activity_at->toIso8601String(),
                    'expires_at' => $session->expires_at->toIso8601String(),
                ],
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var UserSession|null $session */
        $session = $request->attributes->get('nis_session');

        if ($session) {
            $session->forceFill([
                'revoked_at' => now()->utc(),
                'revoked_by' => $user->id,
            ])->save();
        }

        $this->audit->record(
            action: 'auth.logout',
            actor: $user,
            resourceType: 'session',
            resourceId: $session?->id,
            outcome: 'success',
            request: $request,
        );

        $cookie = Cookie::create((string) config('nis.session.cookie_name', 'nis_iams_session'))
            ->withValue('')
            ->withExpires(now()->subDay())
            ->withPath('/')
            ->withSecure((bool) config('nis.session.cookie_secure', false))
            ->withHttpOnly(true)
            ->withSameSite((string) config('nis.session.cookie_same_site', 'lax'));

        return response()->json([
            'data' => ['logged_out' => true],
        ])->withCookie($cookie);
    }

    private function issueAuthenticatedResponse(
        User $user,
        Request $request,
        ?string $keycloakSessionId,
        bool $mfaVerified,
    ): JsonResponse {
        $rawToken = Str::random(64);
        $absoluteMinutes = (int) config('nis.session.absolute_timeout_minutes', 480);

        $session = UserSession::query()->create([
            'user_id' => $user->id,
            'session_token_hash' => hash('sha256', $rawToken),
            'keycloak_session_id' => $keycloakSessionId,
            'ip_address' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 500, ''),
            'mfa_verified' => $mfaVerified,
            'reauthenticated_at' => now()->utc(),
            'last_activity_at' => now()->utc(),
            'expires_at' => now()->utc()->addMinutes($absoluteMinutes),
        ]);

        $user->forceFill([
            'last_login_at' => now()->utc(),
            'last_login_ip' => $request->ip(),
        ])->saveQuietly();

        $this->audit->record(
            action: 'auth.login.success',
            actor: $user,
            resourceType: 'session',
            resourceId: $session->id,
            outcome: 'success',
            details: [
                'mfa_verified' => $mfaVerified,
                'identity_provider' => $keycloakSessionId ? 'keycloak' : 'local_test',
            ],
            request: $request,
        );

        $cookie = Cookie::create((string) config('nis.session.cookie_name', 'nis_iams_session'))
            ->withValue($rawToken)
            ->withExpires($session->expires_at)
            ->withPath('/')
            ->withSecure((bool) config('nis.session.cookie_secure', false))
            ->withHttpOnly(true)
            ->withSameSite((string) config('nis.session.cookie_same_site', 'lax'));

        return response()->json([
            'data' => [
                'mfa_required' => false,
                'user' => $this->formatUser($user),
                'session' => [
                    'id' => $session->id,
                    'mfa_verified' => $session->mfa_verified,
                    'expires_at' => $session->expires_at->toIso8601String(),
                ],
            ],
        ])->withCookie($cookie);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatUser(User $user): array
    {
        $user->loadMissing('roles.permissions');

        return [
            'id' => $user->id,
            'service_number' => $user->service_number,
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'full_name' => $user->full_name,
            'email' => $user->email,
            'directorate' => $user->directorate,
            'formation' => $user->formation,
            'rank' => $user->rank,
            'staff_classification' => $user->staff_classification,
            'status' => $user->status,
            'mfa_enabled' => $user->mfa_enabled,
            'preferred_timezone' => $user->preferred_timezone,
            'preferences' => $user->preferences ?? ['compact_view' => false, 'email_alerts' => true],
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'is_admin' => $user->isAdmin(),
            'roles' => $user->roles->map(fn ($r) => [
                'id' => $r->id,
                'slug' => $r->slug,
                'name' => $r->name,
                'hierarchy_level' => $r->hierarchy_level,
            ])->values(),
            'permissions' => $user->permissionSlugs(),
        ];
    }
}
