<?php

return [
    'keycloak' => [
        'base_url' => env('KEYCLOAK_BASE_URL', 'http://127.0.0.1:8080'),
        'public_url' => env('KEYCLOAK_PUBLIC_URL', 'http://localhost:8080'),
        'realm' => env('KEYCLOAK_REALM', 'nis-iams'),
        'client_id' => env('KEYCLOAK_CLIENT_ID', 'nis-iams-portal'),
        'backend_client_id' => env('KEYCLOAK_BACKEND_CLIENT_ID', 'nis-iams-backend'),
        'backend_client_secret' => env('KEYCLOAK_BACKEND_CLIENT_SECRET', ''),
        'admin_username' => env('KEYCLOAK_ADMIN', 'nis_kc_admin'),
        'admin_password' => env('KEYCLOAK_ADMIN_PASSWORD', ''),
        'jwks_cache_ttl' => (int) env('KEYCLOAK_JWKS_CACHE_TTL', 3600),
    ],

    'session' => [
        'inactivity_timeout_minutes' => (int) env('NIS_SESSION_INACTIVITY_MINUTES', 30),
        'absolute_timeout_minutes' => (int) env('NIS_SESSION_ABSOLUTE_MINUTES', 480),
        'cookie_name' => env('NIS_SESSION_COOKIE', 'nis_iams_session'),
        'cookie_secure' => filter_var(env('NIS_COOKIE_SECURE', false), FILTER_VALIDATE_BOOL),
        'cookie_same_site' => env('NIS_COOKIE_SAME_SITE', 'lax'),
        'require_mfa_for_admins' => filter_var(env('NIS_REQUIRE_MFA_ADMINS', true), FILTER_VALIDATE_BOOL),
    ],

    'security' => [
        'allowed_outbound_hosts' => array_filter(array_map(
            'trim',
            explode(',', (string) env('NIS_ALLOWED_OUTBOUND_HOSTS', 'localhost,127.0.0.1,apisix,keycloak,host.docker.internal,*.immigration.gov.ng'))
        )),
        'block_private_ips' => filter_var(env('NIS_BLOCK_PRIVATE_IPS', true), FILTER_VALIDATE_BOOL),
        'max_login_attempts' => (int) env('NIS_MAX_LOGIN_ATTEMPTS', 5),
        'lockout_minutes' => (int) env('NIS_LOCKOUT_MINUTES', 15),
        'reauth_window_minutes' => (int) env('NIS_REAUTH_WINDOW_MINUTES', 10),
        'apisix_health_url' => env('APISIX_HEALTH_URL', 'http://127.0.0.1:9080/gateway/health'),
    ],
];
