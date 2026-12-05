<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A guest's written wish, voice note or video (one row per profile and kind). Private: only the owning
 * guest session and admins ever reach it, through authorized endpoints.
 *
 * @property string $id
 * @property string $guest_profile_id
 * @property string $kind
 * @property string|null $active_version_id
 * @property int $successful_count
 * @property string|null $pending_key
 * @property int $pending_bytes
 * @property Carbon|null $pending_since
 * @property Carbon|null $last_submitted_at
 * @property Carbon|null $read_at
 * @property Carbon|null $favorite_at
 * @property Carbon|null $flagged_at
 * @property Carbon|null $public_at
 * @property Carbon|null $hidden_at
 * @property Carbon $created_at
 * @property-read MemoryVersion|null $activeVersion
 * @property-read GuestProfile $guestProfile
 */
class Memory extends Model
{
    use HasUlids;

    public const KINDS = ['text', 'audio', 'video'];

    protected $guarded = ['*'];

    protected $attributes = ['successful_count' => 0, 'pending_bytes' => 0];

    protected function casts(): array
    {
        return [
            'successful_count' => 'integer', 'pending_bytes' => 'integer', 'pending_since' => 'datetime', 'last_submitted_at' => 'datetime',
            'read_at' => 'datetime', 'favorite_at' => 'datetime', 'flagged_at' => 'datetime', 'public_at' => 'datetime', 'hidden_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<GuestProfile, $this> */
    public function guestProfile(): BelongsTo
    {
        return $this->belongsTo(GuestProfile::class);
    }

    /** @return BelongsTo<MemoryVersion, $this> */
    public function activeVersion(): BelongsTo
    {
        return $this->belongsTo(MemoryVersion::class, 'active_version_id');
    }

    /** @return HasMany<MemoryVersion, $this> */
    public function versions(): HasMany
    {
        return $this->hasMany(MemoryVersion::class);
    }
}
