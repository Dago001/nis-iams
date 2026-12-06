<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property Carbon $accessed_at
 */
class RecentlyAccessedApplication extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'application_id',
        'accessed_at',
        'access_count',
        'last_ip',
    ];

    protected function casts(): array
    {
        return [
            'accessed_at' => 'datetime',
            'access_count' => 'integer',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<Application, $this> */
    public function application(): BelongsTo
    {
        return $this->belongsTo(Application::class);
    }
}
