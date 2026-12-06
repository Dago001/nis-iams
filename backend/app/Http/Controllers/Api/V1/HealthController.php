<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends Controller
{
    public function health(): JsonResponse
    {
        $dbOk = true;
        try {
            DB::select('SELECT 1');
        } catch (Throwable) {
            $dbOk = false;
        }

        return response()->json([
            'status' => $dbOk ? 'operational' : 'degraded',
            'service' => 'nis-iams-backend',
            'timestamp' => now()->utc()->toIso8601String(),
            'checks' => [
                'database' => $dbOk ? 'up' : 'down',
            ],
        ], $dbOk ? 200 : 503);
    }

    /**
     * Prometheus exposition format metrics endpoint for scraping.
     */
    public function metrics(): Response
    {
        $totalApps = Application::query()->where('is_active', true)->count();
        $operationalApps = Application::query()->where('is_active', true)->where('operational_status', 'operational')->count();
        $unavailableApps = Application::query()->where('is_active', true)->where('operational_status', 'unavailable')->count();
        $activeUsers = User::query()->where('status', 'active')->count();
        $suspendedUsers = User::query()->where('status', 'suspended')->count();

        $lines = [
            '# HELP nis_iams_applications_total Total active registered NIS applications',
            '# TYPE nis_iams_applications_total gauge',
            "nis_iams_applications_total {$totalApps}",
            '# HELP nis_iams_applications_operational Operational registered NIS applications',
            '# TYPE nis_iams_applications_operational gauge',
            "nis_iams_applications_operational {$operationalApps}",
            '# HELP nis_iams_applications_unavailable Unavailable registered NIS applications',
            '# TYPE nis_iams_applications_unavailable gauge',
            "nis_iams_applications_unavailable {$unavailableApps}",
            '# HELP nis_iams_users_active Active NIS officer accounts',
            '# TYPE nis_iams_users_active gauge',
            "nis_iams_users_active {$activeUsers}",
            '# HELP nis_iams_users_suspended Suspended NIS officer accounts',
            '# TYPE nis_iams_users_suspended gauge',
            "nis_iams_users_suspended {$suspendedUsers}",
        ];

        return response(implode("\n", $lines)."\n", 200, [
            'Content-Type' => 'text/plain; version=0.0.4; charset=utf-8',
        ]);
    }
}
