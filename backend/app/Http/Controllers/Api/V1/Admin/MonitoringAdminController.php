<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\AuditLog;
use App\Models\IntegrationEvent;
use App\Models\User;
use App\Services\Integration\IntegrationEngineService;
use App\Services\KeycloakAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Redis;
use Throwable;

class MonitoringAdminController extends Controller
{
    public function __construct(
        private readonly KeycloakAuthService $keycloak,
        private readonly IntegrationEngineService $engine,
    ) {}

    public function overview(): JsonResponse
    {
        $apps = Application::query()->where('is_active', true)->get();

        $appMetrics = [
            'total' => $apps->count(),
            'operational' => $apps->where('operational_status', 'operational')->count(),
            'degraded' => $apps->where('operational_status', 'degraded')->count(),
            'unavailable' => $apps->where('operational_status', 'unavailable')->count(),
            'maintenance' => $apps->where('operational_status', 'maintenance')->count(),
            'integration_pending' => $apps->where('operational_status', 'integration_pending')->count(),
            'not_monitored' => $apps->where('operational_status', 'not_monitored')->count(),
        ];

        $userMetrics = [
            'total' => User::query()->count(),
            'active' => User::query()->where('status', 'active')->count(),
            'suspended' => User::query()->where('status', 'suspended')->count(),
            'inactive' => User::query()->where('status', 'inactive')->count(),
            'mfa_enrolled' => User::query()->where('mfa_enabled', true)->count(),
        ];

        $recentAuthEvents = AuditLog::query()
            ->where('action', 'like', 'auth.%')
            ->orderByDesc('occurred_at')
            ->limit(15)
            ->get();

        $recentIntegrationFailures = IntegrationEvent::query()
            ->with('integration.application:id,name,acronym')
            ->whereIn('status', ['failed', 'dead_letter'])
            ->orderByDesc('created_at')
            ->limit(15)
            ->get();

        $infrastructure = [
            'database' => $this->checkDatabaseHealth(),
            'redis' => $this->checkRedisHealth(),
            'keycloak' => $this->keycloak->checkHealth(),
            'api_gateway' => $this->checkApisixHealth(),
            'queue' => [
                'driver' => config('queue.default'),
                'pending_jobs' => $this->safeTableCount('jobs'),
                'failed_jobs' => $this->safeTableCount('failed_jobs'),
                'status' => $this->safeTableCount('failed_jobs') > 10 ? 'degraded' : 'operational',
            ],
        ];

        return response()->json([
            'data' => [
                'applications' => $appMetrics,
                'users' => $userMetrics,
                'infrastructure' => $infrastructure,
                'recent_auth_events' => $recentAuthEvents,
                'recent_integration_failures' => $recentIntegrationFailures,
                'checked_at' => now()->utc()->toIso8601String(),
            ],
        ]);
    }

    public function runAllHealthChecks(Request $request): JsonResponse
    {
        $apps = Application::query()
            ->with('integration')
            ->where('is_active', true)
            ->get();

        $results = [];
        foreach ($apps as $app) {
            $check = $this->engine->runHealthCheck($app);
            $results[] = [
                'application_id' => $app->id,
                'acronym' => $app->acronym,
                'status' => $check->status,
                'http_status_code' => $check->http_status_code,
                'response_time_ms' => $check->response_time_ms,
                'error_message' => $check->error_message,
                'checked_at' => $check->checked_at->toIso8601String(),
            ];
        }

        return response()->json([
            'data' => [
                'checked_count' => count($results),
                'results' => $results,
            ],
        ]);
    }

    /**
     * @return array{status: string, driver: string, latency_ms: int}
     */
    private function checkDatabaseHealth(): array
    {
        $start = microtime(true);
        try {
            DB::select('SELECT 1');

            return [
                'status' => 'operational',
                'driver' => (string) config('database.default'),
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        } catch (Throwable) {
            return [
                'status' => 'unavailable',
                'driver' => (string) config('database.default'),
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        }
    }

    /**
     * @return array{status: string, latency_ms: int}
     */
    private function checkRedisHealth(): array
    {
        $start = microtime(true);
        try {
            Redis::connection()->ping();

            return [
                'status' => 'operational',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        } catch (Throwable) {
            return [
                'status' => 'unavailable',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        }
    }

    /**
     * @return array{status: string, gateway: string, latency_ms: int}
     */
    private function checkApisixHealth(): array
    {
        $start = microtime(true);
        $url = (string) config('nis.security.apisix_health_url');
        try {
            $res = Http::timeout(4)->get($url);

            return [
                'status' => $res->successful() ? 'operational' : 'degraded',
                'gateway' => 'Apache APISIX',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        } catch (Throwable) {
            return [
                'status' => 'unavailable',
                'gateway' => 'Apache APISIX',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
            ];
        }
    }

    private function safeTableCount(string $table): int
    {
        try {
            return DB::table($table)->count();
        } catch (Throwable) {
            return 0;
        }
    }
}
