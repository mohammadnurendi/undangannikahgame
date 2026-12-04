<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * A self-reported guest name + avatar. The name is not proof of identity and the ID is not a credential.
 *
 * @property string $id
 * @property string $browser_session_id
 * @property string $display_name
 * @property string $name_key
 * @property string $avatar
 * @property Carbon|null $last_seen_at
 * @property Carbon|null $blocked_at
 * @property int|null $blocked_by
 * @property string|null $block_reason
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
#[Fillable(['display_name', 'avatar'])]
class GuestProfile extends Model
{
    use HasUlids;

    protected function casts(): array
    {
        return ['last_seen_at' => 'datetime', 'blocked_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::saving(fn (self $profile) => $profile->name_key = self::nameKey($profile->display_name));
    }

    /** Lower-case, whitespace-collapsed name used only for duplicate hints and search. */
    public static function nameKey(string $name): string
    {
        return Str::lower(trim((string) preg_replace('/\s+/u', ' ', $name)));
    }

    public function isBlocked(): bool
    {
        return $this->blocked_at !== null;
    }

    /** @return BelongsTo<BrowserSession, $this> */
    public function browserSession(): BelongsTo
    {
        return $this->belongsTo(BrowserSession::class);
    }

    /** @return HasOne<Rsvp, $this> */
    public function rsvp(): HasOne
    {
        return $this->hasOne(Rsvp::class);
    }
}
