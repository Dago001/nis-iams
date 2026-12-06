<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property Carbon|null $mfa_verified_at
 * @property Carbon|null $last_synced_at
 * @property Carbon|null $last_login_at
 * @property Carbon|null $suspended_at
 * @property array<string, mixed>|null $preferences
 */
class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'keycloak_sub',
        'service_number',
        'first_name',
        'last_name',
        'email',
        'directorate',
        'formation',
        'rank',
        'staff_classification',
        'status',
        'mfa_enabled',
        'mfa_secret_encrypted',
        'mfa_verified_at',
        'preferred_timezone',
        'preferences',
        'authoritative_source',
        'last_synced_at',
        'last_login_at',
        'last_login_ip',
        'suspended_at',
        'suspended_reason',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'mfa_secret_encrypted',
    ];

    protected function casts(): array
    {
        return [
            'mfa_enabled' => 'boolean',
            'mfa_verified_at' => 'datetime',
            'preferences' => 'array',
            'last_synced_at' => 'datetime',
            'last_login_at' => 'datetime',
            'suspended_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function getFullNameAttribute(): string
    {
        return trim("{$this->first_name} {$this->last_name}");
    }

    /** @return BelongsToMany<Role, $this> */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_roles')
            ->withPivot(['assigned_by', 'assigned_at']);
    }

    /** @return HasMany<UserSession, $this> */
    public function userSessions(): HasMany
    {
        return $this->hasMany(UserSession::class);
    }

    /** @return HasMany<UserApplicationAccess, $this> */
    public function applicationAccess(): HasMany
    {
        return $this->hasMany(UserApplicationAccess::class);
    }

    /** @return HasMany<UserFavourite, $this> */
    public function favourites(): HasMany
    {
        return $this->hasMany(UserFavourite::class);
    }

    /** @return HasMany<RecentlyAccessedApplication, $this> */
    public function recentlyAccessed(): HasMany
    {
        return $this->hasMany(RecentlyAccessedApplication::class);
    }

    /** @return HasMany<Notification, $this> */
    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function hasRole(string $slug): bool
    {
        $roles = $this->relationLoaded('roles') ? $this->roles : $this->roles()->get();

        return $roles->contains('slug', $slug);
    }

    public function hasAnyRole(array $slugs): bool
    {
        $roles = $this->relationLoaded('roles') ? $this->roles : $this->roles()->get();

        return $roles->whereIn('slug', $slugs)->isNotEmpty();
    }

    public function isAdmin(): bool
    {
        return $this->hasAnyRole([
            'super_admin',
            'system_admin',
            'application_admin',
            'security_admin',
            'directorate_admin',
            'formation_admin',
            'read_only_auditor',
        ]);
    }

    /**
     * Collect all distinct permission slugs granted via assigned RBAC roles.
     *
     * @return list<string>
     */
    public function permissionSlugs(): array
    {
        $roles = $this->roles()->with('permissions')->get();
        if ($roles->contains('slug', 'super_admin')) {
            return Permission::query()->pluck('slug')->all();
        }

        return $roles
            ->flatMap(fn (Role $role) => $role->permissions->pluck('slug'))
            ->unique()
            ->values()
            ->all();
    }

    public function hasPermission(string $permissionSlug): bool
    {
        if (! $this->isActive()) {
            return false;
        }

        if ($this->hasRole('super_admin')) {
            return true;
        }

        return in_array($permissionSlug, $this->permissionSlugs(), true);
    }

    /**
     * Least-privilege RBAC + ABAC check for application access.
     */
    public function canAccessApplication(Application $application): bool
    {
        if (! $this->isActive() || ! $application->is_active) {
            return false;
        }

        if ($this->hasAnyRole(['super_admin', 'system_admin'])) {
            return true;
        }

        // 1. Direct explicit user assignment (non-expired, active)
        $direct = $this->applicationAccess()
            ->where('application_id', $application->id)
            ->where('is_active', true)
            ->where(function ($q): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->exists();

        if ($direct) {
            return true;
        }

        // 2. Role + ABAC (directorate / formation) policy match
        $roleIds = $this->roles()->pluck('roles.id')->all();
        $rules = $application->permissions()->get();

        foreach ($rules as $rule) {
            $roleMatch = $rule->role_id === null || in_array($rule->role_id, $roleIds, true);
            $dirMatch = $rule->directorate === null || strcasecmp($rule->directorate, (string) $this->directorate) === 0;
            $formMatch = $rule->formation === null || strcasecmp($rule->formation, (string) $this->formation) === 0;

            if ($roleMatch && $dirMatch && $formMatch) {
                return true;
            }
        }

        return false;
    }
}
