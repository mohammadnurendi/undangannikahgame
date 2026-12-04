<?php

namespace App\Models;

use Illuminate\Auth\Authenticatable as AuthenticatableTrait;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Anonymous, server-managed guest browser session (authenticated by the opaque guest cookie).
 * Not a device or person identity: clearing cookies or switching browsers creates a new one.
 *
 * @property string $id
 * @property string $token_hash
 * @property int $profiles_created
 * @property string|null $active_profile_id
 * @property Carbon $last_seen_at
 * @property Carbon $expires_at
 * @property Carbon|null $blocked_at
 * @property int|null $blocked_by
 * @property string|null $block_reason
 * @property bool $is_demo
 */
#[Fillable(['token_hash', 'last_seen_at', 'expires_at'])]
class BrowserSession extends Model implements Authenticatable
{
    use AuthenticatableTrait, HasUlids;

    protected $hidden = ['token_hash'];

    /** Guest sessions are cookie-based; there is no remember token. */
    public function getRememberTokenName(): string
    {
        return '';
    }

    protected function casts(): array
    {
        return [
            'last_seen_at' => 'datetime',
            'expires_at' => 'datetime',
            'blocked_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    /** @return HasMany<GuestProfile, $this> */
    public function profiles(): HasMany
    {
        return $this->hasMany(GuestProfile::class)->orderBy('created_at');
    }

    /** @return BelongsTo<GuestProfile, $this> */
    public function activeProfile(): BelongsTo
    {
        return $this->belongsTo(GuestProfile::class, 'active_profile_id');
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }
}
