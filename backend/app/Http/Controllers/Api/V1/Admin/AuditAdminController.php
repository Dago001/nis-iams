<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditAdminController extends Controller
{
    public function __construct(
        private readonly AuditService $audit,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query()->with('actor:id,service_number,first_name,last_name');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('actor_service_number', 'like', "%{$search}%")
                    ->orWhere('action', 'like', "%{$search}%")
                    ->orWhere('resource_type', 'like', "%{$search}%")
                    ->orWhere('ip_address', 'like', "%{$search}%");
            });
        }

        if ($outcome = $request->query('outcome')) {
            $query->where('outcome', $outcome);
        }

        if ($action = $request->query('action')) {
            $query->where('action', 'like', "{$action}%");
        }

        $perPage = min(100, max(10, (int) $request->query('per_page', 25)));
        $paginated = $query->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function verifyIntegrity(): JsonResponse
    {
        return response()->json([
            'data' => $this->audit->verifyChainIntegrity(1000),
        ]);
    }
}
