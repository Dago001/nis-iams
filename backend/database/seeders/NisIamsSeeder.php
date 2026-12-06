<?php

namespace Database\Seeders;

use App\Models\Announcement;
use App\Models\Application;
use App\Models\ApplicationCategory;
use App\Models\ApplicationIntegration;
use App\Models\ApplicationPermission;
use App\Models\IntegrationCredentialReference;
use App\Models\Notification;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SystemSetting;
use App\Models\User;
use App\Models\UserApplicationAccess;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class NisIamsSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Seed Granular RBAC Permissions
        $permissionsData = [
            ['slug' => 'users.view', 'name' => 'View Officers', 'module' => 'users', 'description' => 'View officer directory and account status'],
            ['slug' => 'users.manage', 'name' => 'Manage Officers', 'module' => 'users', 'description' => 'Provision, edit, suspend and reactivate officer accounts'],
            ['slug' => 'roles.view', 'name' => 'View Roles', 'module' => 'roles', 'description' => 'Inspect RBAC roles and permission matrices'],
            ['slug' => 'roles.manage', 'name' => 'Manage Roles', 'module' => 'roles', 'description' => 'Create and modify custom RBAC roles'],
            ['slug' => 'applications.view', 'name' => 'View Application Registry', 'module' => 'applications', 'description' => 'View full enterprise application registry'],
            ['slug' => 'applications.manage', 'name' => 'Manage Application Registry', 'module' => 'applications', 'description' => 'Register, modify and deactivate applications and categories'],
            ['slug' => 'access.manage', 'name' => 'Manage Access Assignments', 'module' => 'access', 'description' => 'Grant or revoke officer and directorate application access'],
            ['slug' => 'integrations.view', 'name' => 'View Integrations', 'module' => 'integrations', 'description' => 'Inspect integration adapters and event logs'],
            ['slug' => 'integrations.manage', 'name' => 'Manage Integrations', 'module' => 'integrations', 'description' => 'Configure adapters, rotate credentials and run live tests'],
            ['slug' => 'monitoring.view', 'name' => 'View Monitoring', 'module' => 'monitoring', 'description' => 'View infrastructure health, application availability and outages'],
            ['slug' => 'monitoring.manage', 'name' => 'Manage Monitoring', 'module' => 'monitoring', 'description' => 'Trigger fleet health sweeps and alert configurations'],
            ['slug' => 'audit.view', 'name' => 'View Audit Logs', 'module' => 'audit', 'description' => 'Inspect immutable audit trail and verify chain integrity'],
            ['slug' => 'security.manage', 'name' => 'Manage Security Controls', 'module' => 'security', 'description' => 'Revoke sessions, manage MFA and lockout policies'],
            ['slug' => 'settings.view', 'name' => 'View System Configuration', 'module' => 'settings', 'description' => 'View institutional system configuration'],
            ['slug' => 'settings.manage', 'name' => 'Manage System Configuration', 'module' => 'settings', 'description' => 'Modify institutional settings and publish announcements'],
        ];

        $permissionsBySlug = [];
        foreach ($permissionsData as $p) {
            $permissionsBySlug[$p['slug']] = Permission::query()->updateOrCreate(['slug' => $p['slug']], $p);
        }

        // 2. Seed All 8 Suggested NIS Roles
        $rolesConfig = [
            'super_admin' => [
                'name' => 'Super Administrator',
                'description' => 'Highest institutional governance authority across NIS-IAMS.',
                'hierarchy_level' => 1,
                'permissions' => array_keys($permissionsBySlug),
            ],
            'system_admin' => [
                'name' => 'System Administrator',
                'description' => 'Manages platform infrastructure, users, applications and configuration.',
                'hierarchy_level' => 10,
                'permissions' => ['users.view', 'users.manage', 'roles.view', 'applications.view', 'applications.manage', 'access.manage', 'integrations.view', 'integrations.manage', 'monitoring.view', 'monitoring.manage', 'audit.view', 'security.manage', 'settings.view', 'settings.manage'],
            ],
            'application_admin' => [
                'name' => 'Application Administrator',
                'description' => 'Registers and maintains NIS applications, categories and integration connectors.',
                'hierarchy_level' => 20,
                'permissions' => ['applications.view', 'applications.manage', 'integrations.view', 'integrations.manage', 'monitoring.view', 'monitoring.manage'],
            ],
            'security_admin' => [
                'name' => 'Security Administrator',
                'description' => 'Oversees MFA compliance, session revocation, audit integrity and security policy.',
                'hierarchy_level' => 20,
                'permissions' => ['users.view', 'roles.view', 'audit.view', 'security.manage', 'monitoring.view', 'settings.view'],
            ],
            'directorate_admin' => [
                'name' => 'Directorate Administrator',
                'description' => 'Manages application access assignments for officers within their Directorate.',
                'hierarchy_level' => 30,
                'permissions' => ['users.view', 'applications.view', 'access.manage'],
            ],
            'formation_admin' => [
                'name' => 'Formation Administrator',
                'description' => 'Manages officer directory records within their State Command or Formation.',
                'hierarchy_level' => 40,
                'permissions' => ['users.view', 'access.manage'],
            ],
            'read_only_auditor' => [
                'name' => 'Read-Only Auditor',
                'description' => 'Independent compliance officer with read-only access to logs, users and registry.',
                'hierarchy_level' => 50,
                'permissions' => ['users.view', 'roles.view', 'applications.view', 'integrations.view', 'monitoring.view', 'audit.view', 'settings.view'],
            ],
            'standard_officer' => [
                'name' => 'Standard Officer',
                'description' => 'Authorised NIS personnel accessing assigned operational applications.',
                'hierarchy_level' => 100,
                'permissions' => [],
            ],
        ];

        $rolesBySlug = [];
        foreach ($rolesConfig as $slug => $cfg) {
            $role = Role::query()->updateOrCreate(
                ['slug' => $slug],
                [
                    'name' => $cfg['name'],
                    'description' => $cfg['description'],
                    'hierarchy_level' => $cfg['hierarchy_level'],
                    'is_system' => true,
                ]
            );
            $permIds = collect($cfg['permissions'])->map(fn ($s) => $permissionsBySlug[$s]->id)->all();
            $role->permissions()->sync($permIds);
            $rolesBySlug[$slug] = $role;
        }

        // 3. Seed Officers aligned with Keycloak realm (5-digit numeric Service No as primary identifier)
        $superAdmin = User::query()->updateOrCreate(
            ['service_number' => '00101'],
            [
                'first_name' => 'Adebayo',
                'last_name' => 'Ogunleye',
                'email' => 'a.ogunleye@immigration.gov.ng',
                'directorate' => 'ICT & Cybersecurity',
                'formation' => 'Service Headquarters, Abuja',
                'rank' => 'Deputy Comptroller of Immigration (DCI)',
                'staff_classification' => 'Senior Management Officer',
                'status' => 'active',
                'preferred_timezone' => 'Africa/Lagos',
                'authoritative_source' => 'keycloak_nis_directory',
                'password' => app()->environment('testing') ? Hash::make('NisAdmin@2026!Secure') : null,
            ]
        );
        $superAdmin->roles()->sync([$rolesBySlug['super_admin']->id, $rolesBySlug['standard_officer']->id]);

        $sysAdmin = User::query()->updateOrCreate(
            ['service_number' => '00205'],
            [
                'first_name' => 'Amina',
                'last_name' => 'Ibrahim',
                'email' => 'a.ibrahim@immigration.gov.ng',
                'directorate' => 'ICT & Cybersecurity',
                'formation' => 'Service Headquarters, Abuja',
                'rank' => 'Assistant Comptroller of Immigration (ACI)',
                'staff_classification' => 'Commissioned Officer',
                'status' => 'active',
                'preferred_timezone' => 'Africa/Lagos',
                'authoritative_source' => 'keycloak_nis_directory',
                'password' => app()->environment('testing') ? Hash::make('NisSysAdmin@2026!Sec') : null,
            ]
        );
        $sysAdmin->roles()->sync([$rolesBySlug['system_admin']->id, $rolesBySlug['application_admin']->id, $rolesBySlug['standard_officer']->id]);

        $officer = User::query()->updateOrCreate(
            ['service_number' => '00412'],
            [
                'first_name' => 'Chukwuemeka',
                'last_name' => 'Nwosu',
                'email' => 'c.nwosu@immigration.gov.ng',
                'directorate' => 'Passport & Other Travel Documents',
                'formation' => 'Lagos State Command, Ikoyi',
                'rank' => 'Chief Superintendent of Immigration (CSI)',
                'staff_classification' => 'Commissioned Officer',
                'status' => 'active',
                'preferred_timezone' => 'Africa/Lagos',
                'authoritative_source' => 'keycloak_nis_directory',
                'password' => app()->environment('testing') ? Hash::make('NisOfficer@2026!Pass') : null,
            ]
        );
        $officer->roles()->sync([$rolesBySlug['standard_officer']->id]);

        $auditor = User::query()->updateOrCreate(
            ['service_number' => '00899'],
            [
                'first_name' => 'Fatima',
                'last_name' => 'Bello',
                'email' => 'f.bello@immigration.gov.ng',
                'directorate' => 'Internal Audit & Compliance',
                'formation' => 'Service Headquarters, Abuja',
                'rank' => 'Superintendent of Immigration (SI)',
                'staff_classification' => 'Commissioned Officer',
                'status' => 'active',
                'preferred_timezone' => 'Africa/Lagos',
                'authoritative_source' => 'keycloak_nis_directory',
                'password' => app()->environment('testing') ? Hash::make('NisAuditor@2026!View') : null,
            ]
        );
        $auditor->roles()->sync([$rolesBySlug['read_only_auditor']->id, $rolesBySlug['standard_officer']->id]);

        $suspended = User::query()->updateOrCreate(
            ['service_number' => '01104'],
            [
                'first_name' => 'Ibrahim',
                'last_name' => 'Danladi',
                'email' => 'i.danladi@immigration.gov.ng',
                'directorate' => 'Border Management',
                'formation' => 'Seme Border Command',
                'rank' => 'Inspector of Immigration (II)',
                'staff_classification' => 'Inspectorate Cadre',
                'status' => 'suspended',
                'suspended_at' => now()->subDays(3),
                'suspended_reason' => 'Pending administrative transfer clearance.',
                'preferred_timezone' => 'Africa/Lagos',
                'authoritative_source' => 'keycloak_nis_directory',
            ]
        );
        $suspended->roles()->sync([$rolesBySlug['standard_officer']->id]);

        // 4. Seed All 11 Application Categories from Section 6
        $categoriesData = [
            ['slug' => 'identity-management', 'name' => 'Identity Management', 'icon' => 'Fingerprint', 'sort_order' => 1, 'description' => 'Biometric identity verification, travel document issuance and national identity gateways.'],
            ['slug' => 'personnel-administration', 'name' => 'Personnel Administration', 'icon' => 'Users', 'sort_order' => 2, 'description' => 'Officer nominal roll, postings, promotions, leave and human resource records.'],
            ['slug' => 'finance-administration', 'name' => 'Finance and Administration', 'icon' => 'Landmark', 'sort_order' => 3, 'description' => 'Budget execution, revenue reconciliation and procurement administration.'],
            ['slug' => 'asset-management', 'name' => 'Asset Management', 'icon' => 'Package', 'sort_order' => 4, 'description' => 'Fleet, ICT inventory, armory logistics and facility management.'],
            ['slug' => 'operations', 'name' => 'Operations', 'icon' => 'Shield', 'sort_order' => 5, 'description' => 'Border control, e-Gate command operations and maritime/land patrol systems.'],
            ['slug' => 'investigation-intelligence', 'name' => 'Investigation and Intelligence', 'icon' => 'Search', 'sort_order' => 6, 'description' => 'Case management, watchlist intelligence and Interpol liaison platforms.'],
            ['slug' => 'training-development', 'name' => 'Training and Development', 'icon' => 'GraduationCap', 'sort_order' => 7, 'description' => 'Immigration Training Schools, officer curriculum and academy portals.'],
            ['slug' => 'health-services', 'name' => 'Health Services', 'icon' => 'HeartPulse', 'sort_order' => 8, 'description' => 'NIS medical directorate clinics and officer welfare health portals.'],
            ['slug' => 'visa-residence-services', 'name' => 'Visa and Residence Services', 'icon' => 'Globe', 'sort_order' => 9, 'description' => 'CERPAC, e-Visa adjudication, expatriate quota and residence permit platforms.'],
            ['slug' => 'document-management', 'name' => 'Document Management', 'icon' => 'FileText', 'sort_order' => 10, 'description' => 'Official registry circulars, electronic correspondence and archival systems.'],
            ['slug' => 'other-administrative-services', 'name' => 'Other Administrative Services', 'icon' => 'Briefcase', 'sort_order' => 11, 'description' => 'Supporting institutional utilities and cross-directorate services.'],
        ];

        $categoriesBySlug = [];
        foreach ($categoriesData as $cat) {
            $categoriesBySlug[$cat['slug']] = ApplicationCategory::query()->updateOrCreate(['slug' => $cat['slug']], $cat);
        }

        // 5. Seed Registered Applications (2 REAL Test Simulators clearly marked + institutional pending systems honestly marked)
        $passportSim = Application::query()->updateOrCreate(
            ['slug' => 'nis-passport-issuance-sim'],
            [
                'name' => 'Passport Issuance & Adjudication Portal (OIDC Simulator)',
                'acronym' => 'PIAP-SIM',
                'description' => '[INTEGRATION SIMULATOR] End-to-end OIDC Authorization Code + PKCE federated test application verifying real Keycloak Single Sign-On and live health monitoring.',
                'category_id' => $categoriesBySlug['identity-management']->id,
                'application_url' => 'http://localhost:4101',
                'application_type' => 'web',
                'hosting_environment' => 'simulator',
                'integration_method' => 'oidc',
                'auth_protocol' => 'oidc',
                'api_base_url' => 'http://127.0.0.1:4101',
                'assigned_user_groups' => ['HQ-ICT-Directorate', 'Passport-Directorate'],
                'application_owner' => 'Directorate of Passport & Other Travel Documents',
                'technical_administrator' => 'NIS ICT Integration Engineering Team',
                'support_contact' => 'ict-support@immigration.gov.ng',
                'deployment_environment' => 'testing',
                'operational_status' => 'not_monitored',
                'sso_enabled' => true,
                'is_simulator' => true,
                'is_active' => true,
                'registered_by' => $superAdmin->id,
            ]
        );

        ApplicationIntegration::query()->updateOrCreate(
            ['application_id' => $passportSim->id],
            [
                'adapter_type' => 'oidc',
                'endpoint_url' => 'http://127.0.0.1:4101',
                'health_check_url' => 'http://127.0.0.1:4101/health',
                'auth_config_encrypted' => [
                    'client_id' => 'nis-passport-sim',
                    'scopes' => 'openid profile email',
                    'pkce' => true,
                ],
                'timeout_seconds' => 5,
                'retry_max_attempts' => 3,
                'retry_backoff_ms' => 300,
                'rate_limit_per_minute' => 120,
                'health_check_interval_seconds' => 60,
                'allowed_hosts' => ['127.0.0.1', 'localhost'],
                'is_enabled' => true,
            ]
        );

        $hrSim = Application::query()->updateOrCreate(
            ['slug' => 'nis-personnel-nominal-roll-sim'],
            [
                'name' => 'Personnel & Nominal Roll API Service (REST Simulator)',
                'acronym' => 'PNRS-SIM',
                'description' => '[INTEGRATION SIMULATOR] Live REST API & health-monitoring test simulator demonstrating Bearer credential encryption, idempotent retries, and outage detection.',
                'category_id' => $categoriesBySlug['personnel-administration']->id,
                'application_url' => 'http://localhost:4102',
                'application_type' => 'api',
                'hosting_environment' => 'simulator',
                'integration_method' => 'api',
                'auth_protocol' => 'api_key',
                'api_base_url' => 'http://127.0.0.1:4102',
                'assigned_user_groups' => ['HQ-ICT-Directorate', 'Human-Resources-Directorate', 'Passport-Directorate'],
                'application_owner' => 'Directorate of Human Resource Management',
                'technical_administrator' => 'NIS Enterprise Integration Team',
                'support_contact' => 'hrm-systems@immigration.gov.ng',
                'deployment_environment' => 'testing',
                'operational_status' => 'not_monitored',
                'sso_enabled' => false,
                'is_simulator' => true,
                'is_active' => true,
                'registered_by' => $superAdmin->id,
            ]
        );

        $hrIntegration = ApplicationIntegration::query()->updateOrCreate(
            ['application_id' => $hrSim->id],
            [
                'adapter_type' => 'rest_api',
                'endpoint_url' => 'http://127.0.0.1:4102',
                'health_check_url' => 'http://127.0.0.1:4102/health',
                'auth_config_encrypted' => [
                    'header' => 'Authorization',
                    'scheme' => 'Bearer',
                ],
                'timeout_seconds' => 5,
                'retry_max_attempts' => 3,
                'retry_backoff_ms' => 300,
                'rate_limit_per_minute' => 180,
                'health_check_interval_seconds' => 60,
                'allowed_hosts' => ['127.0.0.1', 'localhost'],
                'is_enabled' => true,
            ]
        );

        IntegrationCredentialReference::query()->updateOrCreate(
            ['integration_id' => $hrIntegration->id, 'credential_name' => 'pnrs_sim_bearer_key'],
            [
                'credential_type' => 'api_key',
                'vault_reference' => 'local-dev://nis-iams/pnrs-sim-key',
                'encrypted_secret' => 'nis-sim-hr-api-token-2026-verified',
                'last_rotated_at' => now()->utc(),
                'created_by' => $superAdmin->id,
            ]
        );

        // Institutional applications awaiting approved production endpoint onboarding (honestly marked integration_pending, SSO=false!)
        $pendingApps = [
            [
                'slug' => 'midas-border-control',
                'name' => 'Migration Information & Data Analysis System',
                'acronym' => 'MIDAS',
                'description' => 'Border control entry/exit passenger verification system across approved air, land and maritime control posts. Pending approved production network onboarding.',
                'category_id' => $categoriesBySlug['operations']->id,
                'application_url' => 'https://midas.internal.immigration.gov.ng',
                'application_type' => 'web',
                'hosting_environment' => 'on_premise_hq',
                'integration_method' => 'local_secure_network',
                'auth_protocol' => 'saml2',
                'assigned_user_groups' => ['Border-Management-Directorate', 'HQ-ICT-Directorate'],
                'application_owner' => 'Directorate of Border Management',
                'technical_administrator' => 'Border ICT Operations Unit',
                'support_contact' => 'border-ict@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'integration_pending',
                'sso_enabled' => false,
                'is_simulator' => false,
            ],
            [
                'slug' => 'cerpac-residence-portal',
                'name' => 'CERPAC & Expatriate Residence Portal',
                'acronym' => 'CERPAC',
                'description' => 'Combined Expatriate Residence Permit and Aliens Card issuance and compliance administration. Pending OIDC federation approval.',
                'category_id' => $categoriesBySlug['visa-residence-services']->id,
                'application_url' => 'https://cerpac.internal.immigration.gov.ng',
                'application_type' => 'web',
                'hosting_environment' => 'gov_cloud',
                'integration_method' => 'oidc',
                'auth_protocol' => 'oidc',
                'assigned_user_groups' => ['Visa-Residency-Directorate', 'HQ-ICT-Directorate'],
                'application_owner' => 'Directorate of Visa & Residency',
                'technical_administrator' => 'Residency Systems Engineering',
                'support_contact' => 'cerpac-support@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'integration_pending',
                'sso_enabled' => false,
                'is_simulator' => false,
            ],
            [
                'slug' => 'nis-edms-registry',
                'name' => 'Electronic Document & Circular Management System',
                'acronym' => 'NIS-EDMS',
                'description' => 'Institutional correspondence registry, Comptroller-General circulars, and secure directorate memo archive.',
                'category_id' => $categoriesBySlug['document-management']->id,
                'application_url' => 'https://edms.internal.immigration.gov.ng',
                'application_type' => 'web',
                'hosting_environment' => 'on_premise_hq',
                'integration_method' => 'legacy_adapter',
                'auth_protocol' => 'legacy_adapter',
                'assigned_user_groups' => ['HQ-ICT-Directorate', 'Passport-Directorate', 'Internal-Audit-Compliance'],
                'application_owner' => 'Office of the Comptroller-General Registry',
                'technical_administrator' => 'Registry ICT Unit',
                'support_contact' => 'registry-support@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'integration_pending',
                'sso_enabled' => false,
                'is_simulator' => false,
            ],
            [
                'slug' => 'nis-intelligence-case-portal',
                'name' => 'Investigation & Watchlist Intelligence Portal',
                'acronym' => 'IWIP',
                'description' => 'Restricted intelligence case tracking and inter-agency verification platform for authorised Investigation & Compliance officers only.',
                'category_id' => $categoriesBySlug['investigation-intelligence']->id,
                'application_url' => 'https://iwip.internal.immigration.gov.ng',
                'application_type' => 'web',
                'hosting_environment' => 'on_premise_hq',
                'integration_method' => 'local_secure_network',
                'auth_protocol' => 'mtls',
                'assigned_user_groups' => ['Investigation-Directorate'],
                'application_owner' => 'Directorate of Investigation & Compliance',
                'technical_administrator' => 'Intelligence Security Systems',
                'support_contact' => 'intel-sec@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'integration_pending',
                'sso_enabled' => false,
                'is_simulator' => false,
            ],
        ];

        $seededPending = [];
        foreach ($pendingApps as $data) {
            $seededPending[$data['slug']] = Application::query()->updateOrCreate(
                ['slug' => $data['slug']],
                array_merge($data, ['is_active' => true, 'registered_by' => $superAdmin->id])
            );
        }

        // 5b. Connected NIS Web Applications (Controlled Launch + Live Health Check Ready)
        $connectedAppsConfig = [
            [
                'slug' => 'nis-local-portal',
                'name' => 'NIS Local Administrative Application',
                'acronym' => 'LOCAL-APP',
                'description' => 'Connected local NIS web application running on 127.0.0.1:8000 with controlled portal launch and live health check monitoring.',
                'category_id' => $categoriesBySlug['other-administrative-services']->id,
                'application_url' => 'http://127.0.0.1:8000/login',
                'application_type' => 'web',
                'hosting_environment' => 'on_premise_hq',
                'integration_method' => 'external_controlled',
                'auth_protocol' => 'none',
                'api_base_url' => 'http://127.0.0.1:8000',
                'assigned_user_groups' => ['HQ-ICT-Directorate', 'All-Authorised-Officers'],
                'application_owner' => 'Directorate of ICT & Cybersecurity',
                'technical_administrator' => 'NIS ICT Integration Engineering Team',
                'support_contact' => 'ict-support@immigration.gov.ng',
                'deployment_environment' => 'testing',
                'operational_status' => 'not_monitored',
                'sso_enabled' => false,
                'is_simulator' => false,
                'health_check_url' => 'http://127.0.0.1:8000/login',
                'allowed_hosts' => ['127.0.0.1', 'localhost'],
            ],
            [
                'slug' => 'nis-ppms-portal',
                'name' => 'NIS PPMS Portal',
                'acronym' => 'PPMS',
                'description' => 'Nigeria Immigration Service PPMS web application (ppms.immigration.gov.ng) connected via controlled portal launch and health monitoring.',
                'category_id' => $categoriesBySlug['personnel-administration']->id,
                'application_url' => 'https://ppms.immigration.gov.ng/',
                'application_type' => 'web',
                'hosting_environment' => 'gov_cloud',
                'integration_method' => 'external_controlled',
                'auth_protocol' => 'none',
                'api_base_url' => 'https://ppms.immigration.gov.ng',
                'assigned_user_groups' => ['Human-Resources-Directorate', 'HQ-ICT-Directorate', 'All-Authorised-Officers'],
                'application_owner' => 'Nigeria Immigration Service',
                'technical_administrator' => 'NIS ICT Operations',
                'support_contact' => 'ict-support@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'not_monitored',
                'sso_enabled' => false,
                'is_simulator' => false,
                'health_check_url' => 'https://ppms.immigration.gov.ng/',
                'allowed_hosts' => ['ppms.immigration.gov.ng'],
            ],
            [
                'slug' => 'nis-niims-portal',
                'name' => 'Nigeria Immigration Information Management System (NIIMS)',
                'acronym' => 'NIIMS',
                'description' => 'Nigeria Immigration Information Management System (niims.immigration.gov.ng) connected via controlled portal launch and live availability monitoring.',
                'category_id' => $categoriesBySlug['identity-management']->id,
                'application_url' => 'https://niims.immigration.gov.ng/',
                'application_type' => 'web',
                'hosting_environment' => 'gov_cloud',
                'integration_method' => 'external_controlled',
                'auth_protocol' => 'none',
                'api_base_url' => 'https://niims.immigration.gov.ng',
                'assigned_user_groups' => ['HQ-ICT-Directorate', 'Passport-Directorate', 'All-Authorised-Officers'],
                'application_owner' => 'Nigeria Immigration Service',
                'technical_administrator' => 'NIS Enterprise Systems Team',
                'support_contact' => 'ict-support@immigration.gov.ng',
                'deployment_environment' => 'production',
                'operational_status' => 'not_monitored',
                'sso_enabled' => false,
                'is_simulator' => false,
                'health_check_url' => 'https://niims.immigration.gov.ng/',
                'allowed_hosts' => ['niims.immigration.gov.ng'],
            ],
        ];

        $seededConnected = [];
        foreach ($connectedAppsConfig as $cfg) {
            $healthUrl = $cfg['health_check_url'];
            $allowedHosts = $cfg['allowed_hosts'];
            unset($cfg['health_check_url'], $cfg['allowed_hosts']);

            $app = Application::query()->updateOrCreate(
                ['slug' => $cfg['slug']],
                array_merge($cfg, ['is_active' => true, 'registered_by' => $superAdmin->id])
            );

            ApplicationIntegration::query()->updateOrCreate(
                ['application_id' => $app->id],
                [
                    'adapter_type' => 'legacy_adapter',
                    'endpoint_url' => $cfg['application_url'],
                    'health_check_url' => $healthUrl,
                    'timeout_seconds' => 8,
                    'retry_max_attempts' => 2,
                    'retry_backoff_ms' => 300,
                    'rate_limit_per_minute' => 120,
                    'health_check_interval_seconds' => 60,
                    'allowed_hosts' => $allowedHosts,
                    'is_enabled' => true,
                ]
            );

            $seededConnected[$cfg['slug']] = $app;
        }

        // 6. Least-Privilege Access Assignments (Standard Officer CSI Nwosu gets Passport Simulator + HR Simulator + EDMS + Connected Apps, NOT IWIP Intelligence or MIDAS!)
        foreach ($seededConnected as $connectedApp) {
            ApplicationPermission::query()->firstOrCreate([
                'application_id' => $connectedApp->id,
                'role_id' => $rolesBySlug['standard_officer']->id,
                'directorate' => null,
                'formation' => null,
                'access_level' => 'launch',
            ]);
        }

        ApplicationPermission::query()->firstOrCreate([
            'application_id' => $passportSim->id,
            'role_id' => $rolesBySlug['standard_officer']->id,
            'directorate' => 'Passport & Other Travel Documents',
            'formation' => null,
            'access_level' => 'launch',
        ]);

        ApplicationPermission::query()->firstOrCreate([
            'application_id' => $seededPending['nis-edms-registry']->id,
            'role_id' => $rolesBySlug['standard_officer']->id,
            'directorate' => null,
            'formation' => null,
            'access_level' => 'read',
        ]);

        UserApplicationAccess::query()->updateOrCreate(
            ['user_id' => $officer->id, 'application_id' => $hrSim->id],
            ['access_level' => 'read', 'granted_by' => $superAdmin->id, 'is_active' => true, 'notes' => 'Authorised personnel lookup access for Ikoyi Passport Command']
        );

        UserApplicationAccess::query()->updateOrCreate(
            ['user_id' => $auditor->id, 'application_id' => $passportSim->id],
            ['access_level' => 'read', 'granted_by' => $superAdmin->id, 'is_active' => true, 'notes' => 'Read-only compliance review']
        );

        // 7. System Settings
        $settings = [
            ['key' => 'institution_name', 'value' => 'Nigeria Immigration Service', 'type' => 'string', 'group' => 'general', 'description' => 'Official institutional header title'],
            ['key' => 'platform_name', 'value' => 'NIS-IAMS — Integrated Administrative Management System', 'type' => 'string', 'group' => 'general', 'description' => 'Full official platform title'],
            ['key' => 'support_desk_email', 'value' => 'ict-servicedesk@immigration.gov.ng', 'type' => 'string', 'group' => 'support', 'description' => 'ICT Service Desk email address'],
            ['key' => 'support_desk_phone', 'value' => '+234 (0) 9 870 0100', 'type' => 'string', 'group' => 'support', 'description' => 'Service Headquarters ICT Helpdesk extension'],
            ['key' => 'session_inactivity_minutes', 'value' => '30', 'type' => 'integer', 'group' => 'security', 'description' => 'Inactivity timeout in minutes before automatic session lock'],
            ['key' => 'session_absolute_minutes', 'value' => '480', 'type' => 'integer', 'group' => 'security', 'description' => 'Maximum absolute session duration in minutes'],
            ['key' => 'mfa_enforce_admins', 'value' => 'true', 'type' => 'boolean', 'group' => 'security', 'description' => 'Require Multi-Factor Authentication for administrative roles'],
            ['key' => 'health_check_interval_seconds', 'value' => '60', 'type' => 'integer', 'group' => 'monitoring', 'description' => 'Default scheduled health check polling interval'],
            ['key' => 'audit_retention_days', 'value' => '2555', 'type' => 'integer', 'group' => 'compliance', 'description' => 'Audit trail retention period in days (7 years per NDPA & public sector guidance)'],
        ];

        foreach ($settings as $s) {
            SystemSetting::query()->updateOrCreate(['key' => $s['key']], array_merge($s, ['updated_by' => $superAdmin->id]));
        }

        // 8. Institutional Announcements & Initial Notifications
        Announcement::query()->firstOrCreate(
            ['title' => 'NIS-IAMS Central Access Portal Phase 1 Onboarding'],
            [
                'content' => 'All Directorate and State Command ICT focal officers should submit approved OIDC/SAML integration parameters to the Enterprise Architecture Unit before cutover. Applications awaiting endpoint onboarding are marked Integration Pending.',
                'severity' => 'info',
                'is_pinned' => true,
                'is_active' => true,
                'created_by' => $superAdmin->id,
            ]
        );

        Announcement::query()->firstOrCreate(
            ['title' => 'Mandatory Multi-Factor Authentication (MFA) Rollout'],
            [
                'content' => 'In accordance with NIS Cybersecurity Directive 2026/04, all officers are encouraged to enroll TOTP Multi-Factor Authentication under Profile > Security.',
                'severity' => 'warning',
                'is_pinned' => false,
                'is_active' => true,
                'created_by' => $superAdmin->id,
            ]
        );

        Notification::query()->firstOrCreate(
            ['title' => 'Welcome to NIS-IAMS Central Administrative Portal', 'user_id' => null],
            [
                'type' => 'announcement',
                'severity' => 'info',
                'message' => 'Your officer profile is linked to your NIS Service Number via Keycloak Central Identity. Contact your Directorate Administrator to request additional application access.',
                'required_permission' => null,
            ]
        );

        Notification::query()->firstOrCreate(
            ['title' => 'Security Operations: Audit Chain Integrity Active', 'user_id' => null],
            [
                'type' => 'security',
                'severity' => 'info',
                'message' => 'SHA-256 tamper-evident audit logging is active for all authentication, authorization, and registry mutations.',
                'required_permission' => 'audit.view',
            ]
        );
    }
}
