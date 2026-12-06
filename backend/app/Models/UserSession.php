<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property Carbon|null $reauthenticated_at
 * @property Carbon $last_activity_at
 * @property Carbon $expires_at
 * @property Carbon|null $revoked_at
 * @property Carbon|null $created_at
 */
class UserSession extends Model
{
    protected $fillable = [
        'user_id',
        'session_token_hash',
        'keycloak_session_id',
        'ip_address',
        'user_agent',
        'mfa_verified',
        'reauthenticated_at',
        'last_activity_at',
        'expires_at',
        'revoked_at',
        'revoked_by',
    ];

    protected function casts(): array
    {
        return [
            'mfa_verified' => 'boolean',
            'reauthenticated_at' => 'datetime',
            'last_activity_at' => 'datetime',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isValid(): bool
    {
        if ($this->revoked_at !== null) {
            return false;
        }

        if ($this->expires_at->isPast()) {
            return false;
        }

        $inactivityMinutes = (int) config('nis.session.inactivity_timeout_minutes', 30);
        if ($this->last_activity_at->copy()->addMinutes($inactivityMinutes)->isPast()) {
            return false;
        }

        return true;
    }

    public function hasRecentReauthentication(): bool
    {
        if ($this->reauthenticated_at === null) {
            return false;
        }

        $window = (int) config('nis.security.reauth_window_minutes', 10);

        return $this->reauthenticated_at->copy()->addMinutes($window)->isFuture();
    }
}
