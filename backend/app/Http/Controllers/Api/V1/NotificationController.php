<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $permissions = $user->permissionSlugs();

        $query = Notification::query()
            ->where(function ($q) use ($user): void {
                $q->where('user_id', $user->id)->orWhereNull('user_id');
            })
            ->where(function ($q) use ($permissions): void {
                $q->whereNull('required_permission')
                    ->orWhereIn('required_permission', $permissions);
            })
            ->orderByDesc('created_at');

        if ($request->query('unread_only') === 'true') {
            $query->whereNull('read_at');
        }

        $items = $query->limit(50)->get();

        return response()->json([
            'data' => $items,
            'meta' => [
                'unread_count' => $items->whereNull('read_at')->count(),
            ],
        ]);
    }

    public function markRead(Request $request, Notification $notification): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($notification->user_id !== null && $notification->user_id !== $user->id) {
            return response()->json([
                'error' => ['code' => 'FORBIDDEN', 'message' => 'Notification does not belong to you.'],
            ], 403);
        }

        if ($notification->required_permission !== null && ! $user->hasPermission($notification->required_permission)) {
            return response()->json([
                'error' => ['code' => 'FORBIDDEN', 'message' => 'You are not authorised to view this notification.'],
            ], 403);
        }

        $notification->forceFill(['read_at' => now()->utc()])->save();

        return response()->json(['data' => $notification]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $permissions = $user->permissionSlugs();

        Notification::query()
            ->where(function ($q) use ($user): void {
                $q->where('user_id', $user->id)->orWhereNull('user_id');
            })
            ->where(function ($q) use ($permissions): void {
                $q->whereNull('required_permission')
                    ->orWhereIn('required_permission', $permissions);
            })
            ->whereNull('read_at')
            ->update(['read_at' => now()->utc()]);

        return response()->json(['data' => ['marked_all_read' => true]]);
    }
}
