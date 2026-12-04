<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * The single active RSVP of a guest profile. Changes are appended to rsvp_history.
 *
 * @property int $id
 * @property string $guest_profile_id
 * @property string $respondent_name
 * @property string $status attending|not_attending|undecided
 * @property int $party_size
 * @property string $last_updated_by guest|admin
 * @property int|null $updated_by_admin_id
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class Rsvp extends Model
{
    public const STATUSES = ['attending', 'not_attending', 'undecided'];

    // Written only through App\Actions\Rsvp\SaveRsvp.
    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['party_size' => 'integer'];
    }

    /** @return BelongsTo<GuestProfile, $this> */
    public function guestProfile(): BelongsTo
    {
        return $this->belongsTo(GuestProfile::class);
    }

    /** @return HasMany<RsvpHistory, $this> */
    public function history(): HasMany
    {
        return $this->hasMany(RsvpHistory::class)->latest('id');
    }
}
