<?php

namespace App\Admin;

use App\Http\Requests\Admin\ListFilters;
use App\Models\Gift;
use App\Models\GuestProfile;
use App\Models\PayoutRecord;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * One query for the gift list, its summary and the CSV, so what an admin sees is what is exported.
 * Anonymous gifts never show a name, sender or profile link here, and are not searchable by name;
 * identity is only revealed on the detail page after re-authentication (audited).
 */
class GiftDirectory
{
    /** Test money (mock gateway, Midtrans sandbox) is always kept apart from real money. */
    public const REAL = 'live';

    /**
     * @param  array<string, mixed>  $f  validated filters
     * @param  array{0: CarbonImmutable|null, 1: CarbonImmutable|null}  $range
     * @return Builder<Gift>
     */
    public static function query(array $f, array $range): Builder
    {
        $query = Gift::query()
            ->leftJoin('guest_profiles as p', 'p.id', '=', 'gifts.guest_profile_id')
            ->leftJoin('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->select(['gifts.*', 'p.display_name', 'p.avatar', 's.is_demo']);

        if ($q = trim((string) ($f['q'] ?? ''))) {
            $query->where(function (Builder $w) use ($q) {
                // Exact identifiers find any gift (reconciliation against a bank statement or provider report).
                $w->where('gifts.provider_order_id', strtoupper($q))->orWhere('gifts.id', strtolower($q))->orWhere('gifts.reference', $q)
                    // Partial matches on guest-typed text (which may contain a name) only for gifts that are not anonymous.
                    ->orWhere(fn (Builder $named) => $named->where('gifts.anonymous', false)->where(fn (Builder $n) => $n
                        ->where('p.name_key', 'like', ListFilters::like(GuestProfile::nameKey($q)))
                        ->orWhere('gifts.sender_name', 'like', ListFilters::like($q))
                        ->orWhere('gifts.reference', 'like', ListFilters::like($q))));
            });
        }
        isset($f['status']) && $query->where('gifts.status', $f['status']);
        isset($f['source']) && $query->where('gifts.source', $f['source']);
        match ($f['money'] ?? null) {
            'real' => $query->where('gifts.environment', self::REAL),
            'test' => $query->where('gifts.environment', '!=', self::REAL),
            default => null,
        };
        ! empty($f['review']) && $query->whereNotNull('gifts.needs_review_at');
        isset($f['anonymous']) && $query->where('gifts.anonymous', $f['anonymous'] === 'yes');
        [$from, $to] = $range;
        $from && $query->where('gifts.created_at', '>=', $from);
        $to && $query->where('gifts.created_at', '<', $to);

        return match ($f['sort'] ?? 'newest') {
            'oldest' => $query->orderBy('gifts.created_at')->orderBy('gifts.id'),
            'amount' => $query->orderByDesc('gifts.amount')->orderByDesc('gifts.id'),
            default => $query->orderByDesc('gifts.created_at')->orderByDesc('gifts.id'),
        };
    }

    /** @return array<string, mixed> list row; anonymous gifts carry no identity */
    public static function row(Gift $gift): array
    {
        $named = ! $gift->anonymous;

        return [
            'id' => $gift->id,
            'source' => $gift->source,
            'status' => $gift->status,
            'amount' => $gift->amount,
            'fee' => $gift->fee,
            'testMoney' => $gift->isTestMoney(),
            'environment' => $gift->environment,
            'anonymous' => $gift->anonymous,
            'displayName' => $named ? ($gift->getAttribute('display_name') ?? $gift->sender_name) : null,
            'senderName' => $named ? $gift->sender_name : null,
            'avatar' => $named ? $gift->getAttribute('avatar') : null,
            'profileId' => $named ? $gift->guest_profile_id : null,
            'isDemo' => (bool) $gift->getAttribute('is_demo'),
            // Guest-typed reference can contain a name.
            'reference' => $named ? $gift->reference : null,
            'orderId' => $gift->provider_order_id,
            'paymentType' => $gift->payment_type,
            'hasProof' => $gift->proof_key !== null,
            'needsReview' => $gift->needs_review_at !== null,
            'createdAt' => $gift->created_at->toIso8601ZuluString(),
            'paidAt' => $gift->paid_at?->toIso8601ZuluString(),
            'transferredAt' => $gift->transferred_at?->toIso8601ZuluString(),
        ];
    }

    /** @return array<string, mixed> */
    public static function summary(): array
    {
        $rows = Gift::query()->selectRaw("environment = 'live' AS real_money, source, status, needs_review_at IS NOT NULL AS review, COUNT(*) AS n, SUM(amount) AS total, SUM(fee) AS fees, SUM(fee IS NULL) AS unknown_fee")
            ->groupBy('real_money', 'source', 'status', 'review')->get();
        $sum = fn (callable $filter, string $column = 'total') => (int) $rows->filter($filter)->sum($column);
        $paidReal = fn ($r) => $r->real_money && $r->status === 'paid';

        return [
            'real' => [
                'verifiedGross' => $sum($paidReal),
                'verifiedCount' => $sum($paidReal, 'n'),
                'bySource' => collect(Gift::SOURCES)->mapWithKeys(fn ($source) => [$source => $sum(fn ($r) => $paidReal($r) && $r->source === $source)])->all(),
                // Fees are only known when a gateway reports them; cash/manual transfers have none we can see.
                'feeKnown' => $sum(fn ($r) => $paidReal($r) && $r->source === 'gateway', 'fees'),
                'feeUnknownCount' => $sum(fn ($r) => $paidReal($r) && $r->source === 'gateway', 'unknown_fee'),
                'pendingCount' => $sum(fn ($r) => $r->real_money && $r->status === 'pending', 'n'),
                'pendingAmount' => $sum(fn ($r) => $r->real_money && $r->status === 'pending'),
            ],
            'test' => [
                'paidGross' => $sum(fn ($r) => ! $r->real_money && $r->status === 'paid'),
                'paidCount' => $sum(fn ($r) => ! $r->real_money && $r->status === 'paid', 'n'),
                'pendingCount' => $sum(fn ($r) => ! $r->real_money && $r->status === 'pending', 'n'),
            ],
            'needsReview' => $sum(fn ($r) => (bool) $r->review, 'n'),
        ];
    }

    /**
     * Gateway money vs payouts recorded from the provider's settlement report, per environment.
     *
     * @return list<array<string, mixed>>
     */
    public static function reconciliation(): array
    {
        $gross = Gift::where('source', 'gateway')->where('status', 'paid')->groupBy('environment')
            ->selectRaw('environment, SUM(amount) AS gross, COUNT(*) AS n')->get()->keyBy('environment');
        $payouts = PayoutRecord::whereNull('voided_at')->groupBy('environment')
            ->selectRaw('environment, SUM(amount) AS paid_out, SUM(COALESCE(fee, 0)) AS fees, COUNT(*) AS n')->get()->keyBy('environment');

        return array_values(collect(['live', 'sandbox'])->map(function (string $env) use ($gross, $payouts) {
            $g = (int) ($gross[$env]->gross ?? 0);
            $out = (int) ($payouts[$env]->paid_out ?? 0);
            $fees = (int) ($payouts[$env]->fees ?? 0);

            return [
                'environment' => $env, 'gross' => $g, 'giftCount' => (int) ($gross[$env]->n ?? 0),
                'paidOut' => $out, 'fees' => $fees, 'payoutCount' => (int) ($payouts[$env]->n ?? 0),
                // Not yet recorded as received; includes fees not yet reported, so it is not "money lost".
                'unaccounted' => $g - $out - $fees,
            ];
        })->all());
    }

    /**
     * Non-anonymous gifts of one profile (guest detail page).
     *
     * @return list<array<string, mixed>>
     */
    public static function forProfile(string $profileId): array
    {
        return array_values(Gift::where('guest_profile_id', $profileId)->where('anonymous', false)
            ->latest('created_at')->limit(20)->get()->map(fn (Gift $g) => self::row($g))->all());
    }
}
