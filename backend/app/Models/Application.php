<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * @property Carbon|null $last_health_check_at
 * @property list<string>|null $assigned_user_groups
 */
class Application extends Model
{
    protected $fillable = [
        'name',
        'acronym',
        'slug',
        'description',
        'logo_url',
        'category_id',
        'application_url',
        'application_type',
        'hosting_environment',
        'integration_method',
        'auth_protocol',
        'api_base_url',
        'assigned_user_groups',
        'application_owner',
        'technical_administrator',
        'support_contact',
        'deployment_environment',
        'operational_status',
        'sso_enabled',
        'is_simulator',
        'is_active',
        'last_health_check_at',
        'last_health_status',
        'last_response_time_ms',
        'registered_by',
    ];

    protected function casts(): array
    {
        return [
            'assigned_user_groups' => 'array',
            'sso_enabled' => 'boolean',
            'is_simulator' => 'boolean',
            'is_active' => 'boolean',
            'last_health_check_at' => 'datetime',
            'last_response_time_ms' => 'integer',
        ];
    }

    /** @return BelongsTo<ApplicationCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(ApplicationCategory::class, 'category_id');
    }

    /** @return HasOne<ApplicationIntegration, $this> */
    public function integration(): HasOne
    {
        return $this->hasOne(ApplicationIntegration::class);
    }

    /** @return HasMany<ApplicationPermission, $this> */
    public function permissions(): HasMany
    {
        return $this->hasMany(ApplicationPermission::class);
    }

    /** @return HasMany<UserApplicationAccess, $this> */
    public function userAccess(): HasMany
    {
        return $this->hasMany(UserApplicationAccess::class);
    }

    /** @return HasMany<ApplicationHealthCheck, $this> */
    public function healthChecks(): HasMany
    {
        return $this->hasMany(ApplicationHealthCheck::class)->latest('checked_at');
    }

    /** @return BelongsTo<User, $this> */
    public function registeredByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'registered_by');
    }
}
