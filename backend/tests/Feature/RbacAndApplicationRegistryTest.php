<?php

use App\Models\Application;
use App\Models\ApplicationCategory;
use App\Models\AuditLog;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\NisIamsSeeder;
use Illuminate\Support\Facades\Http;

function loginAs(object $test, string $serviceNumber, string $password): string
{
    $res = $test->postJson('/api/v1/auth/login', [
        'service_number' => $serviceNumber,
        'password' => $password,
    ])->assertOk();

    $cookie = collect($res->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'nis_iams_session');

    return (string) $cookie->getValue();
}

beforeEach(function (): void {
    Http::fake([
        '*/protocol/openid-connect/token' => Http::response(['error' => 'invalid_grant'], 401),
    ]);
    $this->seed(NisIamsSeeder::class);
});

it('enforces least-privilege application visibility and blocks unauthorized application launch', function (): void {
    $officerToken = loginAs($this, 'NIS/2020/00412', 'NisOfficer@2026!Pass');

    $authorizedApp = Application::query()->where('acronym', 'PIAP-SIM')->firstOrFail();
    $restrictedApp = Application::query()->where('acronym', 'IWIP')->firstOrFail();

    // Officer sees assigned apps, NOT restricted intelligence portal
    $list = $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson('/api/v1/applications')
        ->assertOk();

    $acronyms = collect($list->json('data'))->pluck('acronym')->all();
    expect($acronyms)->toContain('PIAP-SIM')
        ->not->toContain('IWIP');

    // Officer CAN launch assigned application
    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->postJson("/api/v1/applications/{$authorizedApp->id}/launch")
        ->assertOk()
        ->assertJsonPath('data.sso_enabled', true);

    // Officer CANNOT view or launch unassigned restricted application (IDOR/broken access control check)
    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson("/api/v1/applications/{$restrictedApp->id}")
        ->assertStatus(403)
        ->assertJsonPath('error.code', 'APPLICATION_ACCESS_DENIED');

    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->postJson("/api/v1/applications/{$restrictedApp->id}/launch")
        ->assertStatus(403);

    expect(AuditLog::query()->where('action', 'application.launch.denied')->exists())->toBeTrue();
});

it('blocks standard officers from administrative endpoints and logs access denial', function (): void {
    $officerToken = loginAs($this, 'NIS/2020/00412', 'NisOfficer@2026!Pass');

    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson('/api/v1/admin/users')
        ->assertStatus(403);

    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson('/api/v1/admin/audit-logs')
        ->assertStatus(403);

    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->postJson('/api/v1/admin/applications', [])
        ->assertStatus(403);

    expect(AuditLog::query()->where('action', 'access.denied')->count())->toBe(3);
});

it('allows super admin to register, update, and deactivate an application without faking operational or SSO status', function (): void {
    $adminToken = loginAs($this, 'NIS/2018/00101', 'NisAdmin@2026!Secure');
    $category = ApplicationCategory::query()->firstOrFail();

    // Register external app claiming sso_enabled=true -> backend MUST override sso_enabled to false and status to integration_pending
    $created = $this->withHeader('Authorization', "Bearer {$adminToken}")
        ->postJson('/api/v1/admin/applications', [
            'name' => 'NIS Training Academy Portal',
            'acronym' => 'NTAP',
            'description' => 'Training curriculum and cadet portal.',
            'category_id' => $category->id,
            'application_url' => 'https://academy.immigration.gov.ng',
            'application_type' => 'web',
            'hosting_environment' => 'gov_cloud',
            'integration_method' => 'external_controlled',
            'auth_protocol' => 'none',
            'application_owner' => 'Directorate of Training',
            'technical_administrator' => 'Training ICT Lead',
            'support_contact' => 'training-ict@immigration.gov.ng',
            'deployment_environment' => 'production',
            'sso_enabled' => true,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.operational_status', 'integration_pending')
        ->assertJsonPath('data.sso_enabled', false);

    $appId = (int) $created->json('data.id');

    $this->withHeader('Authorization', "Bearer {$adminToken}")
        ->patchJson("/api/v1/admin/applications/{$appId}", [
            'name' => 'NIS Training & Command Academy Portal',
        ])
        ->assertOk()
        ->assertJsonPath('data.name', 'NIS Training & Command Academy Portal');

    $this->withHeader('Authorization', "Bearer {$adminToken}")
        ->postJson("/api/v1/admin/applications/{$appId}/deactivate")
        ->assertOk()
        ->assertJsonPath('data.is_active', false);
});

it('prevents privilege escalation and revokes active sessions upon officer suspension', function (): void {
    $sysAdminToken = loginAs($this, 'NIS/2019/00205', 'NisSysAdmin@2026!Sec');
    $officerToken = loginAs($this, 'NIS/2020/00412', 'NisOfficer@2026!Pass');

    $superAdminRole = Role::query()->where('slug', 'super_admin')->firstOrFail();
    $officer = User::query()->where('service_number', 'NIS/2020/00412')->firstOrFail();

    // System Admin cannot escalate another user to Super Admin
    $this->withHeader('Authorization', "Bearer {$sysAdminToken}")
        ->patchJson("/api/v1/admin/users/{$officer->id}", [
            'role_ids' => [$superAdminRole->id],
        ])
        ->assertStatus(403)
        ->assertJsonPath('error.code', 'PRIVILEGE_ESCALATION_DENIED');

    // Suspending officer immediately invalidates their active session
    $this->withHeader('Authorization', "Bearer {$sysAdminToken}")
        ->postJson("/api/v1/admin/users/{$officer->id}/suspend", [
            'reason' => 'Disciplinary review pending clearance.',
        ])
        ->assertOk()
        ->assertJsonPath('data.status', 'suspended');

    $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson('/api/v1/dashboard')
        ->assertStatus(401);
});

it('filters sensitive notifications strictly by user permission', function (): void {
    $officerToken = loginAs($this, 'NIS/2020/00412', 'NisOfficer@2026!Pass');
    $auditorToken = loginAs($this, 'NIS/2021/00899', 'NisAuditor@2026!View');

    $officerNotifs = $this->withHeader('Authorization', "Bearer {$officerToken}")
        ->getJson('/api/v1/notifications')
        ->assertOk()
        ->json('data');

    $auditorNotifs = $this->withHeader('Authorization', "Bearer {$auditorToken}")
        ->getJson('/api/v1/notifications')
        ->assertOk()
        ->json('data');

    expect(collect($officerNotifs)->pluck('title')->all())
        ->not->toContain('Security Operations: Audit Chain Integrity Active');

    expect(collect($auditorNotifs)->pluck('title')->all())
        ->toContain('Security Operations: Audit Chain Integrity Active');
});
