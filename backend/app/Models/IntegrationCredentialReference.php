<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property Carbon|null $last_rotated_at
 * @property Carbon|null $expires_at
 */
class IntegrationCredentialReference extends Model
{
    protected $table = 'integration_credentials_references';

    protected $fillable = [
        'integration_id',
        'credential_name',
        'credential_type',
        'vault_reference',
        'encrypted_secret',
        'last_rotated_at',
        'expires_at',
        'created_by',
    ];

    protected $hidden = [
        'encrypted_secret',
    ];

    protected function casts(): array
    {
        return [
            'encrypted_secret' => 'encrypted',
            'last_rotated_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<ApplicationIntegration, $this> */
    public function integration(): BelongsTo
    {
        return $this->belongsTo(ApplicationIntegration::class, 'integration_id');
    }
}
