<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Proposed or approved recipient bank account. The latest approved row is the account guests see.
 *
 * @property int $id
 * @property string $bank_name
 * @property string $account_number
 * @property string $account_holder
 * @property string $status pending|approved|rejected|cancelled|superseded
 * @property int $proposed_by
 * @property int|null $decided_by
 * @property Carbon|null $decided_at
 * @property string|null $decision_note
 * @property Carbon $created_at
 */
class RecipientAccountChange extends Model
{
    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['decided_at' => 'datetime'];
    }

    public static function current(): ?self
    {
        return self::where('status', 'approved')->latest('decided_at')->latest('id')->first();
    }

    /** @return BelongsTo<User, $this> */
    public function proposer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'proposed_by');
    }

    /** @return BelongsTo<User, $this> */
    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
