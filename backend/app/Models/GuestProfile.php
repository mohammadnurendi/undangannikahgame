<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A self-reported guest name + avatar. The name is not proof of identity and the ID is not a credential.
 *
 * @property string $id
 * @property string $browser_session_id
 * @property string $display_name
 * @property string $avatar
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
#[Fillable(['display_name', 'avatar'])]
class GuestProfile extends Model
{
    use HasUlids;

    /** @return BelongsTo<BrowserSession, $this> */
    public function browserSession(): BelongsTo
    {
        return $this->belongsTo(BrowserSession::class);
    }
}
