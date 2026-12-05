<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\GiftEvent;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Riwayat Transaksi: the append-only gift history. No names, so anonymous gifts stay anonymous here. */
class GiftEventController extends Controller
{
    public const TYPES = ['created', 'claimed', 'recorded', 'provider_status', 'notification', 'checkout_failed', 'verified', 'rejected',
        'reversed', 'replacement', 'amount_mismatch', 'currency_mismatch', 'order_mismatch', 'amount_missing'];

    public function __invoke(Request $request): Response
    {
        $filters = $request->validate([
            'type' => ['nullable', 'in:'.implode(',', self::TYPES)],
            'actor' => ['nullable', 'in:guest,admin,provider,system'],
            'money' => ['nullable', 'in:real,test'],
            'per_page' => ['nullable', 'integer', 'in:10,25,50,100'],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
        ]);
        $admins = User::pluck('name', 'id');
        $page = GiftEvent::query()->join('gifts as g', 'g.id', '=', 'gift_events.gift_id')
            ->select(['gift_events.*', 'g.amount', 'g.source', 'g.environment', 'g.status as current_status'])
            ->when($filters['type'] ?? null, fn ($q, $type) => $q->where('gift_events.type', $type))
            ->when($filters['actor'] ?? null, fn ($q, $actor) => $q->where('gift_events.actor_type', $actor))
            ->when($filters['money'] ?? null, fn ($q, $money) => $money === 'real' ? $q->where('g.environment', 'live') : $q->where('g.environment', '!=', 'live'))
            ->orderByDesc('gift_events.id')
            ->paginate((int) ($filters['per_page'] ?? 50))->withQueryString()
            ->through(fn (GiftEvent $e) => [
                'id' => $e->id, 'giftId' => $e->gift_id, 'type' => $e->type, 'from' => $e->from_status, 'to' => $e->to_status,
                'actorType' => $e->actor_type, 'actor' => $e->actor_type === 'admin' ? ($admins[(int) $e->actor_id] ?? 'Admin') : null,
                'reason' => $e->reason, 'amount' => (int) $e->getAttribute('amount'), 'source' => $e->getAttribute('source'),
                'testMoney' => $e->getAttribute('environment') !== 'live', 'createdAt' => $e->created_at->toIso8601ZuluString(),
            ]);

        return Inertia::render('gifts/events', ['events' => $page, 'filters' => array_filter(collect($filters)->except('page')->all())]);
    }
}
