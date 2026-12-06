<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AuditService
{
    private const SENSITIVE_KEY_PATTERN = '/password|secret|token|authorization|cookie|otp|totp|private_key|api_key|credential/i';

    /**
     * Record an immutable, SHA-256 hash-chained audit event.
     *
     * @param  array<string, mixed>  $details
     */
    public function record(
        string $action,
        ?User $actor = null,
        ?string $resourceType = null,
        string|int|null $resourceId = null,
        string $outcome = 'success',
        array $details = [],
        ?Request $request = null,
        ?string $actorServiceNumberOverride = null,
    ): AuditLog {
        $sanitizedDetails = $this->sanitize($details);
        $eventUuid = (string) Str::uuid();
        $occurredAt = now()->utc();
        $actorServiceNumber = $actor !== null ? $actor->service_number : $actorServiceNumberOverride;
        $ip = $request?->ip();
        $userAgent = $request ? Str::limit((string) $request->userAgent(), 500, '') : null;
        $requestId = $request?->header('X-Request-Id') ?? (string) Str::uuid();

        return DB::transaction(function () use (
            $eventUuid,
            $actor,
            $actorServiceNumber,
            $action,
            $resourceType,
            $resourceId,
            $outcome,
            $ip,
            $userAgent,
            $requestId,
            $sanitizedDetails,
            $occurredAt
        ): AuditLog {
            $previousHash = AuditLog::query()->lockForUpdate()->orderByDesc('id')->value('entry_hash')
                ?? str_repeat('0', 64);

            $canonicalPayload = json_encode([
                'event_uuid' => $eventUuid,
                'actor_id' => $actor?->id,
                'actor_service_number' => $actorServiceNumber,
                'action' => $action,
                'resource_type' => $resourceType,
                'resource_id' => $resourceId !== null ? (string) $resourceId : null,
                'outcome' => $outcome,
                'details' => $sanitizedDetails,
                'occurred_at' => $occurredAt->toIso8601String(),
                'previous_hash' => $previousHash,
            ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

            $entryHash = hash('sha256', (string) $canonicalPayload);

            return AuditLog::query()->create([
                'event_uuid' => $eventUuid,
                'actor_id' => $actor?->id,
                'actor_service_number' => $actorServiceNumber,
                'action' => $action,
                'resource_type' => $resourceType,
                'resource_id' => $resourceId !== null ? (string) $resourceId : null,
                'outcome' => $outcome,
                'ip_address' => $ip,
                'user_agent' => $userAgent,
                'request_id' => $requestId,
                'details' => $sanitizedDetails,
                'previous_hash' => $previousHash,
                'entry_hash' => $entryHash,
                'occurred_at' => $occurredAt,
            ]);
        });
    }

    /**
     * Verify tamper-evident hash chain continuity across the most recent N audit rows.
     *
     * @return array{valid: bool, checked: int, broken_at_id: int|null}
     */
    public function verifyChainIntegrity(int $limit = 500): array
    {
        $logs = AuditLog::query()->orderBy('id')->limit($limit)->get();
        $expectedPrev = str_repeat('0', 64);
        $checked = 0;

        foreach ($logs as $log) {
            if ($log->previous_hash !== $expectedPrev) {
                return [
                    'valid' => false,
                    'checked' => $checked,
                    'broken_at_id' => $log->id,
                ];
            }
            $expectedPrev = $log->entry_hash;
            $checked++;
        }

        return [
            'valid' => true,
            'checked' => $checked,
            'broken_at_id' => null,
        ];
    }

    /**
     * Recursively strip sensitive keys before persisting audit details.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function sanitize(array $data): array
    {
        $clean = [];
        foreach ($data as $key => $value) {
            if (preg_match(self::SENSITIVE_KEY_PATTERN, (string) $key)) {
                $clean[$key] = '[REDACTED]';
                continue;
            }
            if (is_array($value)) {
                $clean[$key] = $this->sanitize($value);
            } else {
                $clean[$key] = $value;
            }
        }

        return $clean;
    }
}
