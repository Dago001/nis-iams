<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserSession;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProfileController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function updatePreferences(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'preferred_timezone' => ['sometimes', 'string', 'timezone'],
            'preferences' => ['sometimes', 'array'],
            'preferences.compact_view' => ['sometimes', 'boolean'],
            'preferences.email_alerts' => ['sometimes', 'boolean'],
            'preferences.reduced_motion' => ['sometimes', 'boolean'],
            'preferences.default_view' => ['sometimes', 'in:grid,list'],
        ]);

        /** @var User $user */
        $user = $request->user();
        if (isset($validated['preferred_timezone'])) {
            $user->preferred_timezone = $validated['preferred_timezone'];
        }
        if (isset($validated['preferences'])) {
            $user->preferences = array_merge($user->preferences ?? [], $validated['preferences']);
        }
        $user->save();

        $this->audit->record(
            action: 'profile.preferences.updated',
            actor: $user,
            resourceType: 'user',
            resourceId: $user->id,
            outcome: 'success',
            details: ['preferred_timezone' => $user->preferred_timezone],
            request: $request,
        );

        return response()->json([
            'data' => [
                'preferred_timezone' => $user->preferred_timezone,
                'preferences' => $user->preferences,
            ],
        ]);
    }

    public function sessions(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        /** @var UserSession $current */
        $current = $request->attributes->get('nis_session');

        $sessions = $user->userSessions()
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->orderByDesc('last_activity_at')
            ->get()
            ->map(fn (UserSession $s) => [
                'id' => $s->id,
                'ip_address' => $s->ip_address,
                'user_agent' => $s->user_agent,
                'mfa_verified' => $s->mfa_verified,
                'is_current' => $s->id === $current->id,
                'last_activity_at' => $s->last_activity_at->toIso8601String(),
                'expires_at' => $s->expires_at->toIso8601String(),
                'created_at' => $s->created_at?->toIso8601String(),
            ]);

        return response()->json(['data' => $sessions]);
    }

    public function revokeSession(Request $request, UserSession $session): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        if ($session->user_id !== $user->id) {
            return response()->json([
                'error' => ['code' => 'FORBIDDEN', 'message' => 'Cannot revoke another officer\'s session from profile.'],
            ], 403);
        }

        $session->forceFill([
            'revoked_at' => now()->utc(),
            'revoked_by' => $user->id,
        ])->save();

        $this->audit->record(
            action: 'session.revoked.self',
            actor: $user,
            resourceType: 'session',
            resourceId: $session->id,
            outcome: 'success',
            request: $request,
        );

        return response()->json(['data' => ['revoked' => true, 'session_id' => $session->id]]);
    }
}
