<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Funds received from the gateway into the recipient account, entered by an admin from the provider's
 * settlement report. Voided with a reason, never deleted.
 *
 * @property int $id
 * @property string $environment sandbox|live
 * @property int $amount
 * @property int|null $fee
 * @property Carbon $received_on
 * @property string $reference
 * @property string|null $note
 * @property int $recorded_by
 * @property Carbon|null $voided_at
 * @property int|null $voided_by
 * @property string|null $void_reason
 * @property Carbon $created_at
 */
class PayoutRecord extends Model
{
    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'fee' => 'integer', 'received_on' => 'date', 'voided_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
