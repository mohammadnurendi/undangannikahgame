<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use LogicException;

/**
 * Append-only gift history (notifications, status changes, reconciliation, corrections).
 *
 * @property int $id
 * @property string $gift_id
 * @property string $type
 * @property string|null $dedupe_key
 * @property string|null $from_status
 * @property string|null $to_status
 * @property string $actor_type guest|admin|provider|system
 * @property string|null $actor_id
 * @property string|null $reason
 * @property array<string, mixed>|null $data
 * @property Carbon $created_at
 */
class GiftEvent extends Model
{
    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['data' => 'array', 'created_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('Gift events are append-only.'));
        static::deleting(fn () => throw new LogicException('Gift events are append-only.'));
    }
}
