<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Application;
use App\Models\ApplicationCategory;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $allActiveApps = Application::query()
            ->with(['category'])
            ->where('is_active', true)
            ->orderBy('name')
            ->get();

        $authorizedApps = $allActiveApps
            ->filter(fn (Application $app) => $user->canAccessApplication($app))
            ->values();

        $favouriteIds = $user->favourites()->pluck('application_id')->all();
        $authorizedIds = $authorizedApps->pluck('id')->all();

        $recentRecords = $user->recentlyAccessed()
            ->whereIn('application_id', $authorizedIds)
            ->with('application.category')
            ->orderByDesc('accessed_at')
            ->limit(6)
            ->get();

        $frequentRecords = $user->recentlyAccessed()
            ->whereIn('application_id', $authorizedIds)
            ->with('application.category')
            ->orderByDesc('access_count')
            ->limit(6)
            ->get();

        $favourites = $authorizedApps
            ->whereIn('id', $favouriteIds)
            ->values();

        $categories = ApplicationCategory::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(function (ApplicationCategory $cat) use ($authorizedApps): array {
                return [
                    'id' => $cat->id,
                    'slug' => $cat->slug,
                    'name' => $cat->name,
                    'description' => $cat->description,
                    'icon' => $cat->icon,
                    'application_count' => $authorizedApps->where('category_id', $cat->id)->count(),
                ];
            });

        $announcements = Announcement::query()
            ->where('is_active', true)
            ->where(function ($q) use ($user): void {
                $q->whereNull('target_directorate')
                    ->orWhere('target_directorate', $user->directorate);
            })
            ->where(function ($q): void {
                $q->whereNull('starts_at')->orWhere('starts_at', '<=', now());
            })
            ->where(function ($q): void {
                $q->whereNull('ends_at')->orWhere('ends_at', '>=', now());
            })
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->limit(5)
            ->get();

        $userPermissions = $user->permissionSlugs();
        $unreadNotifications = Notification::query()
            ->where(function ($q) use ($user): void {
                $q->where('user_id', $user->id)->orWhereNull('user_id');
            })
            ->where(function ($q) use ($userPermissions): void {
                $q->whereNull('required_permission')
                    ->orWhereIn('required_permission', $userPermissions);
            })
            ->whereNull('read_at')
            ->count();

        $formatApp = fn (Application $app): array => [
            'id' => $app->id,
            'name' => $app->name,
            'acronym' => $app->acronym,
            'slug' => $app->slug,
            'description' => $app->description,
            'logo_url' => $app->logo_url,
            'category' => $app->category ? [
                'id' => $app->category->id,
                'slug' => $app->category->slug,
                'name' => $app->category->name,
                'icon' => $app->category->icon,
            ] : null,
            'application_url' => $app->application_url,
            'integration_method' => $app->integration_method,
            'auth_protocol' => $app->auth_protocol,
            'operational_status' => $app->operational_status,
            'sso_enabled' => $app->sso_enabled,
            'is_simulator' => $app->is_simulator,
            'last_health_check_at' => $app->last_health_check_at?->toIso8601String(),
            'last_response_time_ms' => $app->last_response_time_ms,
            'is_favourite' => in_array($app->id, $favouriteIds, true),
        ];

        return response()->json([
            'data' => [
                'summary' => [
                    'authorized_applications' => $authorizedApps->count(),
                    'operational_count' => $authorizedApps->where('operational_status', 'operational')->count(),
                    'degraded_or_issue_count' => $authorizedApps->whereIn('operational_status', ['degraded', 'unavailable', 'maintenance'])->count(),
                    'sso_enabled_count' => $authorizedApps->where('sso_enabled', true)->count(),
                    'favourites_count' => $favourites->count(),
                    'unread_notifications' => $unreadNotifications,
                ],
                'categories' => $categories,
                'favourites' => $favourites->map($formatApp)->values(),
                'recently_accessed' => $recentRecords
                    ->filter(fn ($r) => $r->application !== null)
                    ->map(fn ($r) => array_merge($formatApp($r->application), [
                        'accessed_at' => $r->accessed_at->toIso8601String(),
                        'access_count' => $r->access_count,
                    ]))
                    ->values(),
                'frequently_accessed' => $frequentRecords
                    ->filter(fn ($r) => $r->application !== null)
                    ->map(fn ($r) => array_merge($formatApp($r->application), [
                        'access_count' => $r->access_count,
                    ]))
                    ->values(),
                'announcements' => $announcements,
                'applications' => $authorizedApps->map($formatApp)->values(),
            ],
        ]);
    }
}
