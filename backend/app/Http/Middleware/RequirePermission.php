<?php

namespace App\Http\Middleware;

use App\Services\AuditService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequirePermission
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();

        if (! $user || ! $user->hasPermission($permission)) {
            $this->audit->record(
                action: 'access.denied',
                actor: $user,
                resourceType: 'permission',
                resourceId: $permission,
                outcome: 'denied',
                details: [
                    'path' => $request->path(),
                    'method' => $request->method(),
                    'required_permission' => $permission,
                ],
                request: $request,
            );

            return response()->json([
                'error' => [
                    'code' => 'FORBIDDEN',
                    'message' => 'You do not have authorisation to perform this action.',
                ],
            ], 403);
        }

        return $next($request);
    }
}
