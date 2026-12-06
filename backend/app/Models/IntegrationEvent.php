<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IntegrationEvent extends Model
{
    protected $fillable = [
        'integration_id',
        'correlation_id',
        'idempotency_key',
        'event_type',
        'direction',
        'status',
        'attempts',
        'max_attempts',
        'http_status',
        'latency_ms',
        'payload_summary',
        'error_message',
        'processed_at',
    ];

    protected function casts(): array
    {
        return [
            'attempts' => 'integer',
            'max_attempts' => 'integer',
            'http_status' => 'integer',
            'latency_ms' => 'integer',
            'payload_summary' => 'array',
            'processed_at' => 'datetime',
        ];
    }

    public function integration(): BelongsTo
    {
        return $this->belongsTo(ApplicationIntegration::class, 'integration_id');
    }
}
