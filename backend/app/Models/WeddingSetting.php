<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Typed operational settings edited from the dashboard (Phase 2+), e.g. rsvp.max_party_size.
 *
 * @property int $id
 * @property string $key
 * @property mixed $value
 */
class WeddingSetting extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['value' => 'json'];
    }
}
