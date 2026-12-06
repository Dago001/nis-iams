<?php

namespace App\Http\Middleware;

use App\Models\UserSession;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateNisSession
{
    public function handle(Request $request, Closure $next): Response
    {
        $rawToken = $request->cookie((string) config('nis.session.cookie_name', 'nis_iams_session'))
            ?? $request->bearerToken();

        if (! is_string($rawToken) || $rawToken === '') {
            return response()->json([
                'error' => [
                    'code' => 'UNAUTHENTICATED',
                    'message' => 'Authentication is required to access this resource.',
                ],
            ], 401);
        }

        $tokenHash = hash('sha256', $rawToken);
        $session = UserSession::query()
            ->with(['user.roles.permissions'])
            ->where('session_token_hash', $tokenHash)
            ->first();

        if (! $session || ! $session->isValid() || ! $session->user) {
            return response()->json([
                'error' => [
                    'code' => 'SESSION_EXPIRED',
                    'message' => 'Your session has expired or been revoked. Please sign in again.',
                ],
            ], 401);
        }

        if (! $session->user->isActive()) {
            return response()->json([
                'error' => [
                    'code' => 'ACCOUNT_SUSPENDED',
                    'message' => 'Your officer account is not active. Contact NIS ICT Support.',
                ],
            ], 403);
        }

        // Sliding inactivity timestamp update (throttled to every 60s to avoid write amplification)
        if ($session->last_activity_at->diffInSeconds(now()) >= 60) {
            $session->forceFill(['last_activity_at' => now()->utc()])->saveQuietly();
        }

        Auth::setUser($session->user);
        $request->setUserResolver(fn () => $session->user);
        $request->attributes->set('nis_session', $session);

        return $next($request);
    }
}
