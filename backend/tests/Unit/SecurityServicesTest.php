<?php

use App\Models\AuditLog;
use App\Services\AuditService;
use App\Services\Integration\RestApiIntegrationAdapter;
use App\Services\SsrfProtectionService;
use App\Services\TotpService;

it('allows explicitly allowlisted outbound URLs and blocks SSRF targets', function (): void {
    $ssrf = new SsrfProtectionService();

    // Valid allowlisted host
    $ssrf->assertSafeUrl('http://127.0.0.1:4101/health', ['127.0.0.1']);
    $ssrf->assertSafeUrl('https://portal.immigration.gov.ng/health', ['*.immigration.gov.ng']);

    // Cloud metadata endpoint blocked
    expect(fn () => $ssrf->assertSafeUrl('http://169.254.169.254/latest/meta-data/'))
        ->toThrow(InvalidArgumentException::class);

    // Non-HTTP scheme blocked
    expect(fn () => $ssrf->assertSafeUrl('file:///etc/passwd', ['localhost']))
        ->toThrow(InvalidArgumentException::class);

    // Embedded credentials blocked
    expect(fn () => $ssrf->assertSafeUrl('https://admin:secret@localhost/health', ['localhost']))
        ->toThrow(InvalidArgumentException::class);

    // Unapproved external domain blocked
    expect(fn () => $ssrf->assertSafeUrl('https://evil.example.com/steal'))
        ->toThrow(InvalidArgumentException::class);
});

it('generates and verifies RFC 6238 TOTP MFA codes accurately', function (): void {
    $totp = new TotpService();
    $secret = $totp->generateSecret();

    expect(strlen($secret))->toBe(32);

    $uri = $totp->getProvisioningUri('NIS/2020/00412', $secret);
    expect($uri)->toContain('otpauth://totp/')
        ->toContain('NIS-IAMS')
        ->toContain("secret={$secret}");

    $now = 1700000000;
    $validCode = $totp->calculateCode($secret, (int) floor($now / 30));

    expect($totp->verifyCode($secret, $validCode, 1, $now))->toBeTrue();
    expect($totp->verifyCode($secret, '000000', 0, $now))->toBeFalse();
    expect($totp->verifyCode($secret, 'abc123', 1, $now))->toBeFalse();
});

it('records immutable hash-chained audit logs and redacts sensitive fields', function (): void {
    $audit = new AuditService();

    $first = $audit->record(
        action: 'auth.login.success',
        actorServiceNumberOverride: 'NIS/2018/00101',
        details: [
            'password' => 'PlaintextMustNotBeStored',
            'api_key' => 'sk_live_secret',
            'nested' => ['token' => 'jwt_secret', 'safe' => 'ok'],
        ]
    );

    $second = $audit->record(
        action: 'admin.application.registered',
        actorServiceNumberOverride: 'NIS/2018/00101',
        resourceType: 'application',
        resourceId: 99,
    );

    expect($first->details['password'])->toBe('[REDACTED]');
    expect($first->details['api_key'])->toBe('[REDACTED]');
    expect($first->details['nested']['token'])->toBe('[REDACTED]');
    expect($first->details['nested']['safe'])->toBe('ok');
    expect($second->previous_hash)->toBe($first->entry_hash);

    $integrity = $audit->verifyChainIntegrity();
    expect($integrity['valid'])->toBeTrue();
    expect($integrity['checked'])->toBe(2);

    // Immutability check: updating or deleting an audit log throws RuntimeException
    expect(fn () => $first->update(['action' => 'tampered']))
        ->toThrow(RuntimeException::class);
    expect(fn () => $first->delete())
        ->toThrow(RuntimeException::class);
    expect(AuditLog::query()->count())->toBe(2);
});

it('verifies HMAC-SHA256 webhook signatures securely', function (): void {
    $adapter = new RestApiIntegrationAdapter(new SsrfProtectionService());
    $payload = '{"event":"officer.updated","service_number":"NIS/2020/00412"}';
    $secret = 'nis-webhook-signing-secret-2026';
    $sig = 'sha256='.hash_hmac('sha256', $payload, $secret);

    expect($adapter->verifyWebhookSignature($payload, $sig, $secret))->toBeTrue();
    expect($adapter->verifyWebhookSignature($payload.'tampered', $sig, $secret))->toBeFalse();
});
