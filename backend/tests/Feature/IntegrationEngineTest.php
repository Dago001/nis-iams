<?php

use App\Models\Application;
use App\Models\ApplicationIntegration;
use App\Models\Notification;
use App\Services\Integration\IntegrationEngineService;
use Database\Seeders\NisIamsSeeder;
use Illuminate\Support\Facades\Http;

beforeEach(function (): void {
    $this->seed(NisIamsSeeder::class);
});

it('rejects SSRF metadata URLs when configuring an application integration', function (): void {
    Http::fake([
        '*/protocol/openid-connect/token' => Http::response(['error' => 'invalid_grant'], 401),
    ]);

    $login = $this->postJson('/api/v1/auth/login', [
        'service_number' => 'NIS/2018/00101',
        'password' => 'NisAdmin@2026!Secure',
    ])->assertOk();
    $token = collect($login->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session')->getValue();

    $app = Application::query()->where('acronym', 'PNRS-SIM')->firstOrFail();

    $this->withHeader('Authorization', "Bearer {$token}")
        ->putJson("/api/v1/admin/applications/{$app->id}/integration", [
            'adapter_type' => 'rest_api',
            'endpoint_url' => 'http://169.254.169.254/latest/meta-data',
            'health_check_url' => 'http://169.254.169.254/latest/meta-data',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error.code', 'SSRF_POLICY_VIOLATION');
});

it('never exposes encrypted integration secrets in API responses', function (): void {
    Http::fake([
        '*/protocol/openid-connect/token' => Http::response(['error' => 'invalid_grant'], 401),
    ]);

    $login = $this->postJson('/api/v1/auth/login', [
        'service_number' => 'NIS/2018/00101',
        'password' => 'NisAdmin@2026!Secure',
    ])->assertOk();
    $token = collect($login->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session')->getValue();

    $integration = ApplicationIntegration::query()->firstOrFail();

    $res = $this->withHeader('Authorization', "Bearer {$token}")
        ->postJson("/api/v1/admin/integrations/{$integration->id}/credentials", [
            'credential_name' => 'test_rotated_key',
            'credential_type' => 'api_key',
            'secret_value' => 'SUPER_SECRET_VALUE_MUST_NOT_LEAK',
        ])
        ->assertStatus(201);

    expect($res->getContent())->not->toContain('SUPER_SECRET_VALUE_MUST_NOT_LEAK');

    $listRes = $this->withHeader('Authorization', "Bearer {$token}")
        ->getJson('/api/v1/admin/integrations')
        ->assertOk();

    expect($listRes->getContent())->not->toContain('SUPER_SECRET_VALUE_MUST_NOT_LEAK');
    expect($listRes->getContent())->not->toContain('nis-sim-hr-api-token-2026-verified');
});

it('updates application health accurately on live health checks and triggers outage alert on failure', function (): void {
    Http::fake([
        'http://127.0.0.1:4102/health' => Http::sequence()
            ->push(['status' => 'operational'], 200)
            ->push(['status' => 'maintenance'], 503)
            ->push(['error' => 'db down'], 500),
    ]);

    /** @var IntegrationEngineService $engine */
    $engine = app(IntegrationEngineService::class);
    $app = Application::query()->with('integration')->where('acronym', 'PNRS-SIM')->firstOrFail();

    // 1. Healthy response -> operational
    $check1 = $engine->runHealthCheck($app);
    expect($check1->status)->toBe('operational');
    expect($app->fresh()->operational_status)->toBe('operational');

    // 2. HTTP 503 -> maintenance
    $check2 = $engine->runHealthCheck($app->fresh('integration'));
    expect($check2->status)->toBe('maintenance');

    // 3. HTTP 500 -> unavailable + restricted outage notification emitted
    $check3 = $engine->runHealthCheck($app->fresh('integration'));
    expect($check3->status)->toBe('unavailable');
    expect(Notification::query()->where('type', 'outage')->where('required_permission', 'monitoring.view')->exists())->toBeTrue();
});

it('enforces idempotency duplicate protection on outbound API calls', function (): void {
    Http::fake([
        'http://127.0.0.1:4102/api/officers/NIS/2020/00412' => Http::response(['data' => ['ok' => true]], 200),
    ]);

    /** @var IntegrationEngineService $engine */
    $engine = app(IntegrationEngineService::class);
    $app = Application::query()->with('integration')->where('acronym', 'PNRS-SIM')->firstOrFail();
    $integration = $app->integration;

    $key = 'idem-test-001';
    $first = $engine->executeApiCall($integration, 'GET', '/api/officers/NIS/2020/00412', [], $key);
    $second = $engine->executeApiCall($integration, 'GET', '/api/officers/NIS/2020/00412', [], $key);

    expect($first['ok'])->toBeTrue();
    expect($first['duplicate_replayed'])->toBeFalse();
    expect($second['ok'])->toBeTrue();
    expect($second['duplicate_replayed'])->toBeTrue();
    Http::assertSentCount(1);
});
