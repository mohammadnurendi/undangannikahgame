<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A wedding gift: gateway checkout, manual transfer claim or cash entry. Written only through App\Gift\GiftLedger.
 *
 * @property string $id
 * @property string|null $guest_profile_id
 * @property string $source gateway|manual|cash
 * @property string $environment mock|sandbox|live
 * @property string|null $provider
 * @property string|null $provider_order_id
 * @property string|null $provider_transaction_id
 * @property string|null $payment_type
 * @property string|null $checkout_url
 * @property int $amount
 * @property int|null $fee
 * @property int|null $net
 * @property string $currency
 * @property string $status pending|paid|failed|expired|refunded|rejected|reversed
 * @property bool $anonymous
 * @property string|null $sender_name
 * @property string|null $reference
 * @property Carbon|null $transferred_at
 * @property string|null $proof_key
 * @property string|null $proof_mime
 * @property string|null $idempotency_key
 * @property Carbon|null $paid_at
 * @property Carbon|null $expires_at
 * @property Carbon|null $status_checked_at
 * @property Carbon|null $needs_review_at
 * @property int|null $recorded_by
 * @property int|null $reviewed_by
 * @property Carbon|null $reviewed_at
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class Gift extends Model
{
    use HasUlids;

    public const SOURCES = ['gateway', 'manual', 'cash'];

    public const STATUSES = ['pending', 'paid', 'failed', 'expired', 'refunded', 'rejected', 'reversed'];

    protected $guarded = ['*'];

    protected function casts(): array
    {
        return [
            'amount' => 'integer', 'fee' => 'integer', 'net' => 'integer', 'anonymous' => 'boolean',
            'transferred_at' => 'datetime', 'paid_at' => 'datetime', 'expires_at' => 'datetime',
            'status_checked_at' => 'datetime', 'needs_review_at' => 'datetime', 'reviewed_at' => 'datetime',
        ];
    }

    public function isTestMoney(): bool
    {
        return $this->environment !== 'live';
    }

    /** @return BelongsTo<GuestProfile, $this> */
    public function guestProfile(): BelongsTo
    {
        return $this->belongsTo(GuestProfile::class);
    }

    /** @return HasMany<GiftEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(GiftEvent::class)->orderBy('id');
    }
}
