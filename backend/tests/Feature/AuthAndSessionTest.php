<?php

use App\Models\AuditLog;
use App\Models\User;
use App\Models\UserSession;
use App\Services\TotpService;
use Database\Seeders\NisIamsSeeder;
use Illuminate\Support\Facades\Http;

beforeEach(function (): void {
    Http::fake([
        '*/protocol/openid-connect/token' => Http::response(['error' => 'invalid_grant'], 401),
    ]);
    $this->seed(NisIamsSeeder::class);
});

it('rejects Service No containing letters or invalid length with HTTP 422', function (): void {
    $this->postJson('/api/v1/auth/login', [
        'service_number' => 'AB123',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_ERROR');

    $this->postJson('/api/v1/auth/login', [
        'service_number' => 'NIS/2020/00412',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertStatus(422);

    $this->postJson('/api/v1/auth/login', [
        'service_number' => '0412',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertStatus(422);
});

it('authenticates an officer with 5-digit Service No and sets HttpOnly session cookie', function (): void {
    $response = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'NisOfficer@2026!Pass',
    ]);

    $response->assertOk()
        ->assertJsonPath('data.mfa_required', false)
        ->assertJsonPath('data.user.service_number', '00412')
        ->assertJsonPath('data.user.is_admin', false)
        ->assertCookie('nis_iams_session');

    $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session');
    expect($cookie)->not->toBeNull();
    expect($cookie->isHttpOnly())->toBeTrue();

    expect(AuditLog::query()->where('action', 'auth.login.success')->exists())->toBeTrue();
});

it('does not disclose Service No existence on invalid login and enforces lockout', function (): void {
    $resUnknown = $this->postJson('/api/v1/auth/login', [
        'service_number' => '99999',
        'password' => 'WrongPassword123!',
    ]);
    $resWrongPass = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'WrongPassword123!',
    ]);

    $resUnknown->assertStatus(401)->assertJsonPath('error.message', 'Invalid Service No or password.');
    $resWrongPass->assertStatus(401)->assertJsonPath('error.message', 'Invalid Service No or password.');

    // Trigger lockout after 5 failed attempts on same Service No
    for ($i = 0; $i < 4; $i++) {
        $this->postJson('/api/v1/auth/login', [
            'service_number' => '00412',
            'password' => 'WrongPassword123!',
        ]);
    }

    $locked = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'NisOfficer@2026!Pass',
    ]);

    $locked->assertStatus(429)->assertJsonPath('error.code', 'TOO_MANY_ATTEMPTS');
});

it('blocks suspended officer accounts from signing in', function (): void {
    $suspended = User::query()->where('service_number', '01104')->firstOrFail();
    $suspended->update(['password' => 'SuspendedPass@2026!']);

    $this->postJson('/api/v1/auth/login', [
        'service_number' => '01104',
        'password' => 'SuspendedPass@2026!',
    ])->assertStatus(403)->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
});

it('enforces full TOTP MFA enrollment and MFA verification login flow', function (): void {
    $login = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertOk();

    $token = collect($login->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session')->getValue();

    // Enroll MFA
    $enroll = $this->withHeader('Authorization', "Bearer {$token}")
        ->postJson('/api/v1/auth/mfa/enroll')
        ->assertOk();

    $secret = (string) $enroll->json('data.secret');
    $totp = new TotpService();
    $validCode = $totp->calculateCode($secret, (int) floor(time() / 30));

    // Confirm MFA enrollment
    $this->withHeader('Authorization', "Bearer {$token}")
        ->postJson('/api/v1/auth/mfa/confirm', ['code' => $validCode])
        ->assertOk()
        ->assertJsonPath('data.mfa_enabled', true);

    // Subsequent login must now require MFA challenge
    $mfaLogin = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertOk()
        ->assertJsonPath('data.mfa_required', true);

    $challengeToken = (string) $mfaLogin->json('data.challenge_token');

    // Reject bad code
    $this->postJson('/api/v1/auth/mfa/verify', [
        'challenge_token' => $challengeToken,
        'code' => '000000',
    ])->assertStatus(422);

    // Accept valid TOTP code and issue session
    $this->postJson('/api/v1/auth/mfa/verify', [
        'challenge_token' => $challengeToken,
        'code' => $totp->calculateCode($secret, (int) floor(time() / 30)),
    ])->assertOk()
        ->assertJsonPath('data.mfa_required', false)
        ->assertJsonPath('data.session.mfa_verified', true);
});

it('revokes session on logout and denies further access with terminated token', function (): void {
    $login = $this->postJson('/api/v1/auth/login', [
        'service_number' => '00412',
        'password' => 'NisOfficer@2026!Pass',
    ])->assertOk();

    $token = collect($login->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session')->getValue();

    $this->withHeader('Authorization', "Bearer {$token}")
        ->getJson('/api/v1/auth/me')
        ->assertOk();

    $this->withHeader('Authorization', "Bearer {$token}")
        ->postJson('/api/v1/auth/logout')
        ->assertOk();

    $this->withHeader('Authorization', "Bearer {$token}")
        ->getJson('/api/v1/auth/me')
        ->assertStatus(401)
        ->assertJsonPath('error.code', 'SESSION_EXPIRED');

    expect(UserSession::query()->whereNotNull('revoked_at')->count())->toBe(1);
});
