<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use RuntimeException;

class AuditLog extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'event_uuid',
        'actor_id',
        'actor_service_number',
        'action',
        'resource_type',
        'resource_id',
        'outcome',
        'ip_address',
        'user_agent',
        'request_id',
        'details',
        'previous_hash',
        'entry_hash',
        'occurred_at',
    ];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'occurred_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Append-only integrity guard: audit records must not be altered or deleted through application logic.
        static::updating(function (): void {
            throw new RuntimeException('Audit log records are immutable and cannot be updated.');
        });

        static::deleting(function (): void {
            throw new RuntimeException('Audit log records are immutable and cannot be deleted.');
        });
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
