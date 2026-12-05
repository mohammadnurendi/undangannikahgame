<?php

namespace App\Http\Controllers\Admin;

use App\Admin\GiftDirectory;
use App\Gift\GiftLedger;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\GiftFilters;
use App\Models\Gift;
use App\Models\GiftEvent;
use App\Models\User;
use App\Support\Audit;
use App\Support\Csv;
use App\Support\WeddingSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Wedding Gift: list, detail, manual-transfer review, cash envelopes and append-only corrections. */
class GiftController extends Controller
{
    private const REVEAL_MINUTES = 10;

    private const STATUS_LABELS = ['pending' => 'Menunggu', 'paid' => 'Diterima', 'failed' => 'Gagal', 'expired' => 'Kedaluwarsa',
        'refunded' => 'Dikembalikan', 'rejected' => 'Ditolak', 'reversed' => 'Dibatalkan (koreksi)'];

    private const SOURCE_LABELS = ['gateway' => 'QRIS online', 'manual' => 'Transfer bank', 'cash' => 'Amplop tunai'];

    public function index(GiftFilters $request): Response
    {
        $page = GiftDirectory::query($request->validated(), $request->utcRange())->paginate($request->perPage())->withQueryString();

        return Inertia::render('gifts/index', [
            'gifts' => $page->through(fn (Gift $g) => GiftDirectory::row($g)),
            'filters' => $request->filters(),
            'summary' => GiftDirectory::summary(),
            'methods' => ['enabled' => (bool) WeddingSettings::get('gifts.enabled'), 'gateway' => GiftLedger::gatewayOpen(), 'manual' => GiftLedger::manualOpen(),
                'gatewayEnvironment' => GiftLedger::provider()?->environment()],
            'maxManual' => (int) config('wedding.gifts.max_manual_amount'),
        ]);
    }

    public function show(Request $request, Gift $gift): Response
    {
        $revealed = ! $gift->anonymous || $this->revealed($request, $gift);
        $gift->load('guestProfile');
        $admins = User::pluck('name', 'id');

        return Inertia::render('gifts/show', [
            'gift' => [
                ...GiftDirectory::row($gift),
                'displayName' => $revealed ? ($gift->guestProfile->display_name ?? $gift->sender_name) : null,
                'senderName' => $revealed ? $gift->sender_name : null,
                'reference' => $revealed ? $gift->reference : null,
                'profileId' => $revealed ? $gift->guest_profile_id : null,
                'avatar' => $revealed ? $gift->guestProfile?->avatar : null,
                'transactionId' => $gift->provider_transaction_id,
                'provider' => $gift->provider,
                'net' => $gift->net,
                'expiresAt' => $gift->expires_at?->toIso8601ZuluString(),
                'reviewedBy' => $gift->reviewed_by ? $admins[$gift->reviewed_by] ?? null : null,
                'reviewedAt' => $gift->reviewed_at?->toIso8601ZuluString(),
                'recordedBy' => $gift->recorded_by ? $admins[$gift->recorded_by] ?? null : null,
            ],
            'revealed' => $revealed,
            'proofUrl' => $gift->proof_key !== null && $revealed ? route('gifts.proof', $gift) : null,
            'events' => $gift->events()->get()->map(fn (GiftEvent $e) => [
                'id' => $e->id, 'type' => $e->type, 'from' => $e->from_status, 'to' => $e->to_status, 'actorType' => $e->actor_type,
                'actor' => $e->actor_type === 'admin' ? ($admins[(int) $e->actor_id] ?? 'Admin') : null,
                'reason' => $e->reason, 'data' => $e->data, 'createdAt' => $e->created_at->toIso8601ZuluString(),
            ]),
            'maxManual' => (int) config('wedding.gifts.max_manual_amount'),
        ]);
    }

    /** Identity of an anonymous gift, for reconciliation only: re-authenticated (route) and audited. */
    public function reveal(Request $request, Gift $gift): RedirectResponse
    {
        if ($gift->anonymous) {
            $request->session()->put("gift_reveal.{$gift->id}", now()->addMinutes(self::REVEAL_MINUTES)->getTimestamp());
            Audit::record('admin.gift_identity_revealed', $request->user(), $gift);
        }

        return redirect()->route('gifts.show', $gift);
    }

    /** Private proof image, never cached; anonymous gifts only after reveal. */
    public function proof(Request $request, Gift $gift): StreamedResponse
    {
        abort_if($gift->proof_key === null || ($gift->anonymous && ! $this->revealed($request, $gift)), 404);
        Audit::record('admin.gift_proof_viewed', $request->user(), $gift);

        return Storage::disk((string) config('wedding.memories.disk'))->response($gift->proof_key, 'bukti-transfer', [
            'Content-Type' => (string) $gift->proof_mime,
            'Cache-Control' => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; img-src 'self'; sandbox",
        ], 'inline');
    }

    public function review(Request $request, GiftLedger $ledger, Gift $gift): RedirectResponse
    {
        $data = $request->validate([
            'decision' => ['required', 'in:verify,reject'],
            // A screenshot alone never verifies a transfer: the admin must have matched the bank statement.
            'statementChecked' => ['exclude_unless:decision,verify', 'accepted'],
            'note' => ['nullable', 'string', 'max:500', 'required_if:decision,reject'],
        ], [
            'statementChecked.accepted' => 'Centang bahwa dana sudah dicocokkan dengan mutasi rekening.',
            'note.required_if' => 'Tulis alasan penolakan.',
        ]);
        $verify = $data['decision'] === 'verify';
        $this->guard(fn () => $ledger->review($request->user(), $gift, $verify, $data['note'] ?? null));
        Inertia::flash('toast', ['type' => 'success', 'message' => $verify ? 'Transfer diverifikasi dan dihitung sebagai hadiah diterima.' : 'Konfirmasi transfer ditolak.']);

        return back();
    }

    public function storeCash(Request $request, GiftLedger $ledger): RedirectResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'integer'],
            'senderName' => ['nullable', 'string', 'max:80'],
            'anonymous' => ['required', 'boolean'],
            'receivedAt' => ['nullable', 'date', 'before:+10 minutes'],
            'note' => ['nullable', 'string', 'max:500'],
        ], ['amount.*' => 'Isi nominal dalam rupiah tanpa desimal.']);
        $gift = $ledger->recordCash($request->user(), [
            'amount' => (int) $data['amount'], 'senderName' => $data['senderName'] ?? null, 'anonymous' => (bool) $data['anonymous'],
            'receivedAt' => isset($data['receivedAt']) ? Carbon::parse($data['receivedAt'], config('wedding.display_timezone'))->utc() : null,
            'note' => $data['note'] ?? null, 'guestProfileId' => null,
        ]);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Amplop tunai Rp'.number_format($gift->amount, 0, ',', '.').' dicatat.']);

        return back();
    }

    public function correct(Request $request, GiftLedger $ledger, Gift $gift): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'replacementAmount' => ['nullable', 'integer'],
        ], ['reason.*' => 'Tulis alasan koreksi (minimal 5 karakter).', 'replacementAmount.integer' => 'Nominal pengganti harus rupiah tanpa desimal.']);
        $replacement = $this->guard(fn () => $ledger->correct($request->user(), $gift, $data['reason'], isset($data['replacementAmount']) ? (int) $data['replacementAmount'] : null));
        Inertia::flash('toast', ['type' => 'success', 'message' => $replacement ? 'Catatan lama dibatalkan dan pengganti dicatat.' : 'Catatan dibatalkan.']);

        return $replacement ? redirect()->route('gifts.show', $replacement) : back();
    }

    public function export(GiftFilters $request): StreamedResponse
    {
        Audit::record('admin.export', $request->user(), null, ['type' => 'gifts', 'filters' => $request->filters()]);
        $rows = GiftDirectory::query($request->validated(), $request->utcRange())->lazy(500)->map(function (Gift $g) {
            $r = GiftDirectory::row($g);

            return [$r['id'], $r['anonymous'] ? 'Anonim' : ($r['displayName'] ?? ''), self::SOURCE_LABELS[$r['source']], self::STATUS_LABELS[$r['status']],
                $r['amount'], $r['fee'] ?? 'tidak diketahui', $r['testMoney'] ? 'uji (bukan uang sungguhan)' : 'nyata',
                $r['orderId'] ?? '', $r['reference'] ?? '', GuestController::wib($r['createdAt']), GuestController::wib($r['paidAt']),
                $r['needsReview'] ? 'ya' : 'tidak', $r['isDemo'] ? 'demo' : 'nyata'];
        });

        return Csv::download(Csv::filename('hadiah'), ['ID', 'Nama', 'Metode', 'Status', 'Nominal (Rp)', 'Biaya (Rp)', 'Jenis uang', 'Order ID',
            'Referensi', 'Dibuat (WIB)', 'Diterima (WIB)', 'Perlu ditinjau', 'Sumber data'], $rows, $request->delimiter());
    }

    private function revealed(Request $request, Gift $gift): bool
    {
        return (int) $request->session()->get("gift_reveal.{$gift->id}", 0) > now()->getTimestamp();
    }

    /**
     * Ledger state errors (already decided, not correctable) become a form error instead of a 500.
     *
     * @template T
     *
     * @param  callable(): T  $action
     * @return T
     */
    private function guard(callable $action): mixed
    {
        try {
            return $action();
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['gift' => 'Aksi tidak bisa dilakukan pada status hadiah saat ini. Muat ulang halaman.']);
        }
    }
}
