<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property array<string, mixed>|null $auth_config_encrypted
 * @property list<string>|null $allowed_hosts
 * @property Carbon|null $last_tested_at
 */
class ApplicationIntegration extends Model
{
    protected $fillable = [
        'application_id',
        'adapter_type',
        'endpoint_url',
        'health_check_url',
        'auth_config_encrypted',
        'timeout_seconds',
        'retry_max_attempts',
        'retry_backoff_ms',
        'rate_limit_per_minute',
        'health_check_interval_seconds',
        'allowed_hosts',
        'circuit_state',
        'consecutive_failures',
        'last_tested_at',
        'last_test_status',
        'last_test_message',
        'is_enabled',
    ];

    protected $hidden = [
        'auth_config_encrypted',
    ];

    protected function casts(): array
    {
        return [
            'auth_config_encrypted' => 'encrypted:array',
            'allowed_hosts' => 'array',
            'timeout_seconds' => 'integer',
            'retry_max_attempts' => 'integer',
            'retry_backoff_ms' => 'integer',
            'rate_limit_per_minute' => 'integer',
            'health_check_interval_seconds' => 'integer',
            'consecutive_failures' => 'integer',
            'last_tested_at' => 'datetime',
            'is_enabled' => 'boolean',
        ];
    }

    /** @return BelongsTo<Application, $this> */
    public function application(): BelongsTo
    {
        return $this->belongsTo(Application::class);
    }

    /** @return HasMany<IntegrationCredentialReference, $this> */
    public function credentials(): HasMany
    {
        return $this->hasMany(IntegrationCredentialReference::class, 'integration_id');
    }

    /** @return HasMany<IntegrationEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(IntegrationEvent::class, 'integration_id')->latest();
    }

    /**
     * Return safe, non-secret auth configuration metadata for administrative display.
     *
     * @return array<string, mixed>
     */
    public function safeAuthConfig(): array
    {
        $raw = $this->auth_config_encrypted;
        if (! is_array($raw)) {
            return [];
        }

        $sanitized = [];
        foreach ($raw as $key => $value) {
            if (preg_match('/secret|password|token|key|private/i', (string) $key)) {
                $sanitized[$key] = '••••••••';
            } else {
                $sanitized[$key] = $value;
            }
        }

        return $sanitized;
    }
}
