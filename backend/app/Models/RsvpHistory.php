<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use LogicException;

/**
 * Append-only RSVP change record.
 *
 * @property int $id
 * @property int $rsvp_id
 * @property string $actor_type
 * @property string|null $actor_id
 * @property string $respondent_name
 * @property string $status
 * @property int $party_size
 * @property Carbon $created_at
 */
class RsvpHistory extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'rsvp_history';

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('RSVP history is append-only.'));
        static::deleting(fn () => throw new LogicException('RSVP history is append-only.'));
    }
}
