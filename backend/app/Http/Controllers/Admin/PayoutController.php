<?php

namespace App\Http\Controllers\Admin;

use App\Admin\GiftDirectory;
use App\Gift\RecipientAccounts;
use App\Http\Controllers\Controller;
use App\Models\Gift;
use App\Models\PayoutRecord;
use App\Models\RecipientAccountChange;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Pencairan Dana: the recipient account (owner-approved), payouts entered from the provider's settlement
 * report (no payout integration exists) and the gateway reconciliation. Records are voided, never deleted.
 */
class PayoutController extends Controller
{
    public function index(Request $request): Response
    {
        $admins = User::pluck('name', 'id');
        $account = fn (RecipientAccountChange $c) => [
            'id' => $c->id, 'bankName' => $c->bank_name, 'accountNumber' => $c->account_number, 'accountHolder' => $c->account_holder,
            'status' => $c->status, 'proposedBy' => $admins[$c->proposed_by] ?? null, 'proposedById' => $c->proposed_by,
            'decidedBy' => $c->decided_by ? $admins[$c->decided_by] ?? null : null, 'decisionNote' => $c->decision_note,
            'createdAt' => $c->created_at->toIso8601ZuluString(), 'decidedAt' => $c->decided_at?->toIso8601ZuluString(),
        ];

        return Inertia::render('gifts/payouts', [
            'current' => ($current = RecipientAccountChange::current()) ? $account($current) : null,
            'pending' => ($pending = RecipientAccountChange::where('status', 'pending')->first()) ? $account($pending) : null,
            'history' => RecipientAccountChange::whereNotIn('status', ['pending'])->latest('id')->limit(10)->get()->map($account),
            'canApprove' => $request->user()->can('approveRecipient', Gift::class),
            'userId' => $request->user()->id,
            'payouts' => PayoutRecord::latest('received_on')->latest('id')->limit(100)->get()->map(fn (PayoutRecord $p) => [
                'id' => $p->id, 'environment' => $p->environment, 'amount' => $p->amount, 'fee' => $p->fee, 'receivedOn' => $p->received_on->toDateString(),
                'reference' => $p->reference, 'note' => $p->note, 'recordedBy' => $admins[$p->recorded_by] ?? null,
                'voidedAt' => $p->voided_at?->toIso8601ZuluString(), 'voidReason' => $p->void_reason,
            ]),
            'reconciliation' => GiftDirectory::reconciliation(),
        ]);
    }

    public function proposeAccount(Request $request, RecipientAccounts $accounts): RedirectResponse
    {
        $request->merge(['accountNumber' => preg_replace('/[\s.-]/', '', (string) $request->input('accountNumber'))]);
        $data = $request->validate([
            'bankName' => ['required', 'string', 'max:60'],
            'accountNumber' => ['required', 'regex:/^\d{5,30}$/'],
            'accountHolder' => ['required', 'string', 'max:80'],
        ], ['accountNumber.*' => 'Nomor rekening hanya angka, 5–30 digit.', 'bankName.*' => 'Isi nama bank.', 'accountHolder.*' => 'Isi nama pemilik rekening.']);
        $accounts->propose($request->user(), ['bankName' => (string) $data['bankName'], 'accountNumber' => (string) $data['accountNumber'], 'accountHolder' => (string) $data['accountHolder']]);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Usulan rekening dibuat. Rekening baru berlaku setelah disetujui pengantin lain.']);

        return redirect()->route('payouts.index');
    }

    public function decideAccount(Request $request, RecipientAccounts $accounts, RecipientAccountChange $change, string $decision): RedirectResponse
    {
        $reason = $request->validate(['reason' => ['nullable', 'string', 'max:500']])['reason'] ?? null;
        $accounts->decide($request->user(), $change, $decision === 'approve', $reason);
        Inertia::flash('toast', ['type' => 'success', 'message' => $decision === 'approve' ? 'Rekening penerima disetujui dan kini tampil untuk tamu.' : 'Usulan rekening ditolak.']);

        return redirect()->route('payouts.index');
    }

    public function cancelAccount(Request $request, RecipientAccounts $accounts, RecipientAccountChange $change): RedirectResponse
    {
        $accounts->cancel($request->user(), $change);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Usulan rekening dibatalkan.']);

        return back();
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'environment' => ['required', 'in:sandbox,live'],
            'amount' => ['required', 'integer', 'min:1', 'max:1000000000'],
            'fee' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'receivedOn' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'reference' => ['required', 'string', 'max:80'],
            'note' => ['nullable', 'string', 'max:500'],
        ], ['amount.*' => 'Isi nominal yang diterima (rupiah).', 'reference.*' => 'Isi referensi dari laporan settlement.', 'receivedOn.*' => 'Tanggal diterima tidak valid.']);
        $payout = (new PayoutRecord)->forceFill([
            'environment' => $data['environment'], 'amount' => $data['amount'], 'fee' => $data['fee'] ?? null, 'received_on' => $data['receivedOn'],
            'reference' => $data['reference'], 'note' => $data['note'] ?? null, 'recorded_by' => $request->user()->id,
        ]);
        $payout->save();
        Audit::record('admin.payout_recorded', $request->user(), $payout, ['amount' => $payout->amount, 'environment' => $payout->environment]);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Pencairan dicatat.']);

        return back();
    }

    public function void(Request $request, PayoutRecord $payout): RedirectResponse
    {
        $reason = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:500']], ['reason.*' => 'Tulis alasan pembatalan (minimal 5 karakter).'])['reason'];
        DB::transaction(function () use ($request, $payout, $reason) {
            $locked = PayoutRecord::whereKey($payout->id)->lockForUpdate()->firstOrFail();
            if ($locked->voided_at !== null) {
                throw ValidationException::withMessages(['reason' => 'Catatan ini sudah dibatalkan.']);
            }
            $locked->forceFill(['voided_at' => now(), 'voided_by' => $request->user()->id, 'void_reason' => $reason])->save();
            Audit::record('admin.payout_voided', $request->user(), $locked, ['amount' => $locked->amount]);
        });
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Catatan pencairan dibatalkan (tetap tersimpan di riwayat).']);

        return back();
    }
}
