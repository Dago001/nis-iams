<?php

use App\Http\Controllers\Api\V1\Admin\ApplicationAdminController;
use App\Http\Controllers\Api\V1\Admin\AuditAdminController;
use App\Http\Controllers\Api\V1\Admin\CategoryAdminController;
use App\Http\Controllers\Api\V1\Admin\IntegrationAdminController;
use App\Http\Controllers\Api\V1\Admin\MonitoringAdminController;
use App\Http\Controllers\Api\V1\Admin\RoleAdminController;
use App\Http\Controllers\Api\V1\Admin\SystemSettingsAdminController;
use App\Http\Controllers\Api\V1\Admin\UserAdminController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\PortalApplicationController;
use App\Http\Controllers\Api\V1\ProfileController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Public operational probes & OIDC discovery config
    Route::get('/health', [HealthController::class, 'health']);
    Route::get('/metrics', [HealthController::class, 'metrics']);

    // Authentication routes
    Route::prefix('auth')->group(function (): void {
        Route::get('/oidc/config', [AuthController::class, 'oidcConfig']);
        Route::post('/oidc/callback', [AuthController::class, 'oidcCallback']);
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/mfa/verify', [AuthController::class, 'verifyMfa']);

        Route::middleware('nis.auth')->group(function (): void {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
            Route::post('/mfa/enroll', [AuthController::class, 'enrollMfa']);
            Route::post('/mfa/confirm', [AuthController::class, 'confirmMfaEnrollment']);
            Route::post('/reauthenticate', [AuthController::class, 'reauthenticate']);
        });
    });

    // Authenticated Officer Portal routes
    Route::middleware('nis.auth')->group(function (): void {
        Route::get('/dashboard', [DashboardController::class, 'index']);

        Route::get('/applications', [PortalApplicationController::class, 'index']);
        Route::get('/applications/{application}', [PortalApplicationController::class, 'show']);
        Route::post('/applications/{application}/launch', [PortalApplicationController::class, 'launch']);
        Route::post('/applications/{application}/favourite', [PortalApplicationController::class, 'addFavourite']);
        Route::delete('/applications/{application}/favourite', [PortalApplicationController::class, 'removeFavourite']);
        Route::get('/favourites', [PortalApplicationController::class, 'favourites']);
        Route::get('/recent', [PortalApplicationController::class, 'recent']);

        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);

        Route::patch('/profile/preferences', [ProfileController::class, 'updatePreferences']);
        Route::get('/profile/sessions', [ProfileController::class, 'sessions']);
        Route::delete('/profile/sessions/{session}', [ProfileController::class, 'revokeSession']);

        // Administrative routes — strictly enforced with backend RBAC permissions
        Route::prefix('admin')->group(function (): void {
            // User management
            Route::get('/users', [UserAdminController::class, 'index'])->middleware('nis.permission:users.view');
            Route::post('/users', [UserAdminController::class, 'store'])->middleware('nis.permission:users.manage');
            Route::get('/users/{user}', [UserAdminController::class, 'show'])->middleware('nis.permission:users.view');
            Route::patch('/users/{user}', [UserAdminController::class, 'update'])->middleware('nis.permission:users.manage');
            Route::post('/users/{user}/suspend', [UserAdminController::class, 'suspend'])->middleware('nis.permission:users.manage');
            Route::post('/users/{user}/reactivate', [UserAdminController::class, 'reactivate'])->middleware('nis.permission:users.manage');
            Route::post('/users/{user}/revoke-sessions', [UserAdminController::class, 'revokeSessions'])->middleware('nis.permission:security.manage');
            Route::post('/users/{user}/applications', [UserAdminController::class, 'assignApplication'])->middleware('nis.permission:access.manage');
            Route::delete('/users/{user}/applications/{applicationId}', [UserAdminController::class, 'revokeApplication'])->middleware('nis.permission:access.manage');

            // Role management
            Route::get('/roles', [RoleAdminController::class, 'index'])->middleware('nis.permission:roles.view');
            Route::post('/roles', [RoleAdminController::class, 'store'])->middleware('nis.permission:roles.manage');
            Route::patch('/roles/{role}', [RoleAdminController::class, 'update'])->middleware('nis.permission:roles.manage');

            // Application registry
            Route::get('/applications', [ApplicationAdminController::class, 'index'])->middleware('nis.permission:applications.view');
            Route::post('/applications', [ApplicationAdminController::class, 'store'])->middleware('nis.permission:applications.manage');
            Route::patch('/applications/{application}', [ApplicationAdminController::class, 'update'])->middleware('nis.permission:applications.manage');
            Route::post('/applications/{application}/deactivate', [ApplicationAdminController::class, 'deactivate'])->middleware('nis.permission:applications.manage');
            Route::put('/applications/{application}/access-rules', [ApplicationAdminController::class, 'syncAccessRules'])->middleware('nis.permission:access.manage');

            // Categories
            Route::get('/categories', [CategoryAdminController::class, 'index'])->middleware('nis.permission:applications.view');
            Route::post('/categories', [CategoryAdminController::class, 'store'])->middleware('nis.permission:applications.manage');
            Route::patch('/categories/{category}', [CategoryAdminController::class, 'update'])->middleware('nis.permission:applications.manage');

            // Integrations
            Route::get('/integrations', [IntegrationAdminController::class, 'index'])->middleware('nis.permission:integrations.view');
            Route::put('/applications/{application}/integration', [IntegrationAdminController::class, 'upsert'])->middleware('nis.permission:integrations.manage');
            Route::post('/integrations/{integration}/credentials', [IntegrationAdminController::class, 'storeCredential'])->middleware('nis.permission:integrations.manage');
            Route::post('/integrations/{integration}/test', [IntegrationAdminController::class, 'testConnection'])->middleware('nis.permission:integrations.manage');
            Route::get('/integrations/events', [IntegrationAdminController::class, 'events'])->middleware('nis.permission:integrations.view');

            // Monitoring
            Route::get('/monitoring', [MonitoringAdminController::class, 'overview'])->middleware('nis.permission:monitoring.view');
            Route::post('/monitoring/health-sweep', [MonitoringAdminController::class, 'runAllHealthChecks'])->middleware('nis.permission:monitoring.manage');

            // Audit logs
            Route::get('/audit-logs', [AuditAdminController::class, 'index'])->middleware('nis.permission:audit.view');
            Route::get('/audit-logs/verify-integrity', [AuditAdminController::class, 'verifyIntegrity'])->middleware('nis.permission:audit.view');

            // Settings & Announcements
            Route::get('/settings', [SystemSettingsAdminController::class, 'index'])->middleware('nis.permission:settings.view');
            Route::patch('/settings', [SystemSettingsAdminController::class, 'update'])->middleware('nis.permission:settings.manage');
            Route::post('/announcements', [SystemSettingsAdminController::class, 'createAnnouncement'])->middleware('nis.permission:settings.manage');
        });
    });
});
