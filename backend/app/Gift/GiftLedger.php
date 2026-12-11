<?php

namespace App\Gift;

use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use App\Models\Gift;
use App\Models\GiftEvent;
use App\Models\GuestProfile;
use App\Models\RecipientAccountChange;
use App\Models\User;
use App\Support\Audit;
use App\Support\WeddingSettings;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/**
 * The only writer of gifts. Every status change goes through transition(): it locks the gift row, checks the
 * allowlist and appends a gift_events row in the same transaction. Paid history is never edited or deleted;
 * corrections reverse the original and (optionally) record a replacement.
 */
class GiftLedger
{
    /** Allowed status changes; anything else is ignored (provider) or refused (admin). */
    private const TRANSITIONS = [
        'pending' => ['paid', 'failed', 'expired', 'rejected'],
        // A provider may settle after it reported failure/expiry (late payment): accepted but flagged for review.
        'failed' => ['paid'],
        'expired' => ['paid'],
        'paid' => ['refunded', 'reversed'],
        'refunded' => [],
        'rejected' => [],
        'reversed' => [],
    ];

    public static function provider(): ?PaymentProvider
    {
        return match (config('wedding.gifts.provider')) {
            // Defence in depth: EnvironmentGuard already refuses to boot production with a gateway configured.
            'mock' => app()->isProduction() ? null : app(MockProvider::class),
            // Production never; staging (WEDDING_DEPLOYMENT=staging, boot-guarded to a staging.* host) may, sandbox hosts only.
            'midtrans_sandbox' => app()->isProduction() && config('wedding.deployment') !== 'staging' ? null : app(MidtransSandboxProvider::class),
            default => null,
        };
    }

    public static function gatewayOpen(): bool
    {
        return self::giftsOpen() && WeddingSettings::get('gifts.gateway_enabled') && self::provider() !== null;
    }

    public static function manualOpen(): bool
    {
        return self::giftsOpen() && WeddingSettings::get('gifts.manual_enabled') && RecipientAccountChange::current() !== null;
    }

    public static function qrisOpen(): bool
    {
        $qris = config('wedding.gifts.qris');

        return self::giftsOpen() && $qris['name'] !== '' && Storage::disk($qris['disk'])->exists($qris['path']);
    }

    /** @return array<string, mixed> what the Amplop station needs, plus the active profile's own gifts */
    public static function state(GuestProfile $profile): array
    {
        $provider = self::provider();
        $account = RecipientAccountChange::current();
        $gifts = Gift::where('guest_profile_id', $profile->id)->whereIn('source', ['gateway', 'manual'])
            ->latest('created_at')->latest('id')->limit(20)->get();

        return [
            'enabled' => self::giftsOpen(),
            'currency' => 'IDR',
            'presets' => config('wedding.gifts.presets'),
            'gateway' => [
                'enabled' => self::gatewayOpen(),
                // Test money must be visibly labelled to the guest.
                'environment' => $provider?->environment(),
                'min' => (int) config('wedding.gifts.min_amount'),
                'max' => (int) config('wedding.gifts.max_gateway_amount'),
            ],
            'manual' => [
                'enabled' => self::manualOpen(),
                'min' => (int) config('wedding.gifts.min_amount'),
                'max' => (int) config('wedding.gifts.max_manual_amount'),
                'account' => $account === null ? null : [
                    'bankName' => $account->bank_name, 'accountNumber' => $account->account_number, 'accountHolder' => $account->account_holder,
                ],
                'proofMaxBytes' => (int) config('wedding.gifts.proof.max_bytes'),
                'proofTypes' => config('wedding.gifts.proof.mimes'),
            ],
            'qris' => self::qrisOpen()
                ? ['enabled' => true, 'name' => config('wedding.gifts.qris.name'), 'imageUrl' => '/api/v1/me/gifts/qris']
                : ['enabled' => false],
            'gifts' => $gifts->map(fn (Gift $gift) => self::guestView($gift))->all(),
        ];
    }

    /** @return array<string, mixed> */
    public static function guestView(Gift $gift): array
    {
        $open = $gift->source === 'gateway' && $gift->status === 'pending' && $gift->checkout_url !== null
            && ($gift->expires_at === null || $gift->expires_at->isFuture());

        return [
            'id' => $gift->id,
            'source' => $gift->source,
            'amount' => $gift->amount,
            'status' => $gift->status,
            'anonymous' => $gift->anonymous,
            'testMode' => $gift->isTestMoney(),
            'createdAt' => $gift->created_at->toIso8601ZuluString(),
            'paidAt' => $gift->paid_at?->toIso8601ZuluString(),
            'checkoutUrl' => $open ? $gift->checkout_url : null,
        ];
    }

    /** Starts a hosted checkout. Amount and order id come from the server, never from the provider page. */
    public function createGateway(GuestProfile $profile, BrowserSession $session, int $amount, bool $anonymous, string $key): Gift
    {
        $existing = $this->replay($profile, $key, ['source' => 'gateway', 'amount' => $amount, 'anonymous' => $anonymous]);
        if ($existing !== null) {
            return $existing;
        }
        $provider = self::provider();
        if (! self::gatewayOpen() || $provider === null) {
            throw new ApiException(409, 'GIFT_METHOD_CLOSED', 'Pembayaran online sedang tidak tersedia. Kamu tetap bisa memakai transfer bank.');
        }
        $this->ensureAmount($amount, (int) config('wedding.gifts.max_gateway_amount'));

        try {
            $gift = DB::transaction(function () use ($profile, $session, $amount, $anonymous, $key, $provider) {
                $gift = (new Gift)->forceFill([
                    'guest_profile_id' => $profile->id,
                    'source' => 'gateway',
                    'environment' => $provider->environment(),
                    'provider' => $provider->name(),
                    // Unique, unguessable and not derived from the guest's name.
                    'provider_order_id' => 'JB-'.Str::upper((string) Str::ulid()),
                    'amount' => $amount,
                    'currency' => 'IDR',
                    'status' => 'pending',
                    'anonymous' => $anonymous,
                    'idempotency_key' => $key,
                    'expires_at' => now()->addMinutes((int) config('wedding.gifts.checkout_expiry_minutes')),
                ]);
                $gift->save();
                $this->event($gift, 'created', null, 'pending', 'guest', (string) $session->id);

                return $gift;
            });
        } catch (UniqueConstraintViolationException) {
            // A concurrent request with the same key won the insert.
            return $this->replay($profile, $key, ['source' => 'gateway', 'amount' => $amount, 'anonymous' => $anonymous])
                ?? throw new ApiException(409, 'IDEMPOTENCY_IN_PROGRESS', 'Permintaan yang sama masih diproses.', ['Retry-After' => '1']);
        }

        try {
            $url = $provider->createCheckout($gift);
        } catch (GatewayUnavailable $e) {
            Log::warning('gift.checkout_failed', ['gift' => $gift->id, 'provider' => $provider->name(), 'error' => $e->getMessage()]);
            $this->transition($gift, 'failed', 'system', null, 'checkout_failed', 'Checkout tidak dapat dibuat.');
            throw new ApiException(503, 'GATEWAY_UNAVAILABLE', 'Layanan pembayaran sedang tidak dapat dihubungi. Coba lagi sebentar lagi atau gunakan transfer bank.', ['Retry-After' => '30']);
        }
        $gift->forceFill(['checkout_url' => $url])->save();
        Audit::record('guest.gift_checkout_created', $session, $profile, ['gift' => $gift->id, 'amount' => $amount, 'environment' => $gift->environment]);

        return $gift;
    }

    /**
     * Manual transfer claim: always pending until an admin matches it against the bank statement.
     *
     * @param  array{amount: int, anonymous: bool, senderName: ?string, reference: ?string, transferredAt: ?Carbon}  $data
     */
    public function claimManual(GuestProfile $profile, BrowserSession $session, array $data, ?UploadedFile $proof, string $key): Gift
    {
        $compare = ['source' => 'manual', 'amount' => $data['amount'], 'anonymous' => $data['anonymous'], 'sender_name' => $data['senderName'], 'reference' => $data['reference']];
        $existing = $this->replay($profile, $key, $compare);
        if ($existing !== null) {
            return $existing;
        }
        if (! self::manualOpen()) {
            throw new ApiException(409, 'GIFT_METHOD_CLOSED', 'Konfirmasi transfer sedang tidak tersedia.');
        }
        $this->ensureAmount($data['amount'], (int) config('wedding.gifts.max_manual_amount'));

        [$proofKey, $proofMime] = $proof === null ? [null, null] : $this->storeProof($proof);
        try {
            $gift = DB::transaction(function () use ($profile, $session, $data, $key, $proofKey, $proofMime) {
                $gift = (new Gift)->forceFill([
                    'guest_profile_id' => $profile->id,
                    'source' => 'manual',
                    'environment' => 'live', // real money claimed by a guest; unverified until reviewed
                    'amount' => $data['amount'],
                    'currency' => 'IDR',
                    'status' => 'pending',
                    'anonymous' => $data['anonymous'],
                    'sender_name' => $data['senderName'],
                    'reference' => $data['reference'],
                    'transferred_at' => $data['transferredAt'],
                    'proof_key' => $proofKey,
                    'proof_mime' => $proofMime,
                    'idempotency_key' => $key,
                    'needs_review_at' => now(),
                ]);
                $gift->save();
                $this->event($gift, 'claimed', null, 'pending', 'guest', (string) $session->id, data: ['proof' => $proofKey !== null]);

                return $gift;
            });
        } catch (Throwable $e) {
            if ($proofKey !== null) {
                Storage::disk((string) config('wedding.memories.disk'))->delete($proofKey);
            }
            if ($e instanceof UniqueConstraintViolationException) {
                return $this->replay($profile, $key, $compare)
                    ?? throw new ApiException(409, 'IDEMPOTENCY_IN_PROGRESS', 'Permintaan yang sama masih diproses.', ['Retry-After' => '1']);
            }
            throw $e;
        }
        Audit::record('guest.gift_claimed', $session, $profile, ['gift' => $gift->id, 'amount' => $gift->amount, 'proof' => $proofKey !== null]);

        return $gift;
    }

    /**
     * Applies the status the server fetched from the provider. Notifications only trigger this; their body is
     * never trusted. $dedupeKey makes a redelivered notification a no-op.
     */
    public function sync(Gift $gift, string $actorType = 'system', ?string $dedupeKey = null): Gift
    {
        $provider = self::provider();
        if ($gift->source !== 'gateway' || $provider === null || $provider->name() !== $gift->provider || $provider->environment() !== $gift->environment) {
            return $gift;
        }
        if ($dedupeKey !== null && GiftEvent::where('dedupe_key', $dedupeKey)->exists()) {
            // Already applied by a parallel delivery: report the committed status, not the one loaded before it.
            return $gift->refresh();
        }
        $remote = $provider->fetchStatus($gift);

        try {
            return DB::transaction(function () use ($gift, $remote, $actorType, $dedupeKey) {
                $locked = Gift::whereKey($gift->id)->lockForUpdate()->firstOrFail();
                $locked->forceFill(['status_checked_at' => now()])->save();
                $data = ['provider_status' => $remote->providerStatus, 'amount' => $remote->amount, 'currency' => $remote->currency];

                $problem = match (true) {
                    $remote->orderId !== $locked->provider_order_id => 'order_mismatch',
                    $remote->status === 'pending' => null,
                    $remote->amount === null && in_array($remote->status, ['paid', 'refunded'], true) => 'amount_missing',
                    $remote->amount !== null && $remote->amount !== $locked->amount => 'amount_mismatch',
                    $remote->currency !== null && $remote->currency !== $locked->currency => 'currency_mismatch',
                    default => null,
                };
                if ($problem !== null) {
                    // Never mark paid on a mismatch: keep the status, flag for a human and keep the evidence.
                    $locked->forceFill(['needs_review_at' => $locked->needs_review_at ?? now()])->save();
                    $this->event($locked, $problem, $locked->status, $locked->status, $actorType, null, 'Data provider tidak cocok dengan pesanan.', $data, $dedupeKey);
                    Log::warning('gift.provider_mismatch', ['gift' => $locked->id, 'problem' => $problem]);

                    return $locked;
                }

                $allowed = $remote->status !== $locked->status && in_array($remote->status, self::TRANSITIONS[$locked->status], true);
                if (! $allowed) {
                    // Duplicate or out-of-order notification: history only.
                    if ($dedupeKey !== null) {
                        $this->event($locked, 'notification', $locked->status, $locked->status, $actorType, null, null, $data, $dedupeKey);
                    }

                    return $locked;
                }

                $late = $remote->status === 'paid' && $locked->status !== 'pending';
                $locked->forceFill(array_filter([
                    'provider_transaction_id' => $remote->transactionId,
                    'payment_type' => $remote->paymentType,
                    'paid_at' => $remote->status === 'paid' ? now() : null,
                    'needs_review_at' => $late || $remote->partial ? now() : null,
                ], fn ($value) => $value !== null));

                return $this->transition($locked, $remote->status, $actorType, null, 'provider_status', $late ? 'Pembayaran diterima setelah gagal/kedaluwarsa.' : null, $data, $dedupeKey);
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            return $gift->refresh(); // the same notification was processed concurrently
        }
    }

    /** Manual claim decision. Verifying requires the admin to confirm they matched the bank statement. */
    public function review(User $admin, Gift $gift, bool $verified, ?string $note): Gift
    {
        return DB::transaction(function () use ($admin, $gift, $verified, $note) {
            $locked = Gift::whereKey($gift->id)->lockForUpdate()->firstOrFail();
            if ($locked->source !== 'manual' || $locked->status !== 'pending') {
                throw new RuntimeException('Only pending manual claims can be reviewed.');
            }
            $locked->forceFill([
                'reviewed_by' => $admin->id,
                'reviewed_at' => now(),
                'needs_review_at' => null,
                'paid_at' => $verified ? ($locked->transferred_at ?? now()) : null,
            ]);
            $this->transition($locked, $verified ? 'paid' : 'rejected', 'admin', (string) $admin->id, $verified ? 'verified' : 'rejected', $note);
            Audit::record($verified ? 'admin.gift_verified' : 'admin.gift_rejected', $admin, $locked, ['amount' => $locked->amount]);

            return $locked;
        });
    }

    /**
     * Cash envelope (or another gift received outside the system) entered by an admin: received money, paid.
     *
     * @param  array{amount: int, senderName: ?string, anonymous: bool, receivedAt: ?Carbon, note: ?string, guestProfileId: ?string}  $data
     */
    public function recordCash(User $admin, array $data): Gift
    {
        $this->ensureAmount($data['amount'], (int) config('wedding.gifts.max_manual_amount'));

        return DB::transaction(function () use ($admin, $data) {
            $gift = (new Gift)->forceFill([
                'guest_profile_id' => $data['guestProfileId'],
                'source' => 'cash',
                'environment' => 'live',
                'amount' => $data['amount'],
                'currency' => 'IDR',
                'status' => 'paid',
                'anonymous' => $data['anonymous'],
                'sender_name' => $data['senderName'],
                'paid_at' => $data['receivedAt'] ?? now(),
                'recorded_by' => $admin->id,
            ]);
            $gift->save();
            $this->event($gift, 'recorded', null, 'paid', 'admin', (string) $admin->id, $data['note']);
            Audit::record('admin.gift_cash_recorded', $admin, $gift, ['amount' => $gift->amount]);

            return $gift;
        });
    }

    /**
     * Correction of a paid manual/cash gift: the original is reversed (kept, with reason) and, when a corrected
     * amount is given, a replacement paid gift is recorded. Gateway amounts are the provider's, not editable.
     */
    public function correct(User $admin, Gift $gift, string $reason, ?int $replacementAmount): ?Gift
    {
        if ($replacementAmount !== null) {
            $this->ensureAmount($replacementAmount, (int) config('wedding.gifts.max_manual_amount'));
        }

        return DB::transaction(function () use ($admin, $gift, $reason, $replacementAmount) {
            $locked = Gift::whereKey($gift->id)->lockForUpdate()->firstOrFail();
            if ($locked->source === 'gateway' || $locked->status !== 'paid') {
                throw new RuntimeException('Only paid manual or cash gifts can be corrected.');
            }
            $replacement = null;
            if ($replacementAmount !== null) {
                $replacement = $locked->replicate(['provider_order_id', 'provider_transaction_id', 'proof_key', 'idempotency_key', 'needs_review_at']);
                $replacement->forceFill(['amount' => $replacementAmount, 'recorded_by' => $admin->id, 'reviewed_by' => $admin->id, 'reviewed_at' => now()]);
                $replacement->save();
                $this->event($replacement, 'replacement', null, 'paid', 'admin', (string) $admin->id, $reason, ['replaces' => $locked->id, 'from_amount' => $locked->amount]);
            }
            $this->transition($locked, 'reversed', 'admin', (string) $admin->id, 'reversed', $reason, ['replaced_by' => $replacement?->id]);
            Audit::record('admin.gift_corrected', $admin, $locked, ['from_amount' => $locked->amount, 'to_amount' => $replacementAmount, 'replacement' => $replacement?->id]);

            return $replacement;
        });
    }

    /**
     * Changes status of a gift that the caller already locked inside a transaction.
     *
     * @param  array<string, mixed>|null  $data
     */
    private function transition(Gift $gift, string $to, string $actorType, ?string $actorId, string $type, ?string $reason = null, ?array $data = null, ?string $dedupeKey = null): Gift
    {
        $from = $gift->status;
        if (! in_array($to, self::TRANSITIONS[$from], true)) {
            throw new RuntimeException("Gift transition {$from} → {$to} is not allowed.");
        }
        $gift->forceFill(['status' => $to])->save();
        $this->event($gift, $type, $from, $to, $actorType, $actorId, $reason, $data, $dedupeKey);

        return $gift;
    }

    /** @param  array<string, mixed>|null  $data */
    private function event(Gift $gift, string $type, ?string $from, ?string $to, string $actorType, ?string $actorId, ?string $reason = null, ?array $data = null, ?string $dedupeKey = null): void
    {
        (new GiftEvent)->forceFill([
            'gift_id' => $gift->id, 'type' => $type, 'dedupe_key' => $dedupeKey,
            'from_status' => $from, 'to_status' => $to, 'actor_type' => $actorType, 'actor_id' => $actorId,
            'reason' => $reason === null ? null : mb_substr($reason, 0, 500),
            'data' => $data === null ? null : array_filter($data, fn ($value) => $value !== null),
        ])->save();
    }

    /**
     * Same profile + same Idempotency-Key returns the gift already created; a different payload is refused.
     *
     * @param  array<string, mixed>  $compare
     */
    private function replay(GuestProfile $profile, string $key, array $compare): ?Gift
    {
        $gift = Gift::where('guest_profile_id', $profile->id)->where('idempotency_key', $key)->first();
        if ($gift === null) {
            return null;
        }
        foreach ($compare as $column => $value) {
            if ($gift->getAttribute($column) !== $value) {
                throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key sudah dipakai untuk data yang berbeda.');
            }
        }
        if ($gift->source === 'gateway' && $gift->status === 'pending' && $gift->checkout_url === null) {
            throw new ApiException(409, 'IDEMPOTENCY_IN_PROGRESS', 'Permintaan yang sama masih diproses.', ['Retry-After' => '1']);
        }

        return $gift;
    }

    private function ensureAmount(int $amount, int $max): void
    {
        $min = (int) config('wedding.gifts.min_amount');
        if ($amount < $min || $amount > $max) {
            throw ValidationException::withMessages(['amount' => 'Nominal harus antara Rp'.number_format($min, 0, ',', '.').' dan Rp'.number_format($max, 0, ',', '.').'.']);
        }
    }

    private static function giftsOpen(): bool
    {
        return (bool) WeddingSettings::get('gifts.enabled');
    }

    /**
     * Private proof image, checked by content (not by name or client MIME). Stored under a random key.
     *
     * @return array{string, string}
     */
    private function storeProof(UploadedFile $file): array
    {
        $path = (string) $file->getRealPath();
        $mime = (string) (new \finfo(FILEINFO_MIME_TYPE))->file($path);
        $size = @getimagesize($path);
        if (! in_array($mime, config('wedding.gifts.proof.mimes'), true) || $size === false || $size[0] < 1 || $size[0] > 10_000 || $size[1] > 10_000) {
            throw ValidationException::withMessages(['proof' => 'Bukti transfer harus gambar JPG, PNG, atau WebP.']);
        }
        if ((int) $file->getSize() > (int) config('wedding.gifts.proof.max_bytes')) {
            throw new ApiException(413, 'PROOF_TOO_LARGE', 'Ukuran bukti transfer maksimal '.intdiv((int) config('wedding.gifts.proof.max_bytes'), 1000).' KB.');
        }
        $extension = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime];
        $key = trim((string) config('wedding.gifts.proof.dir'), '/').'/'.Str::random(40).'.'.$extension;
        Storage::disk((string) config('wedding.memories.disk'))->putFileAs(dirname($key), $file, basename($key));

        return [$key, $mime];
    }
}
