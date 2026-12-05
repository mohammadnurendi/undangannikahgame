<?php

namespace App\Gift;

use App\Models\RecipientAccountChange;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The single bank account guests transfer to. Any admin may propose a change; it takes effect only when an
 * owner (bride/groom) who did not propose it approves it, re-authenticated (route middleware). The previous
 * account stays in history as "superseded". Audit records never contain the full account number.
 */
class RecipientAccounts
{
    /** @param  array{bankName: string, accountNumber: string, accountHolder: string}  $data */
    public function propose(User $admin, array $data): RecipientAccountChange
    {
        return DB::transaction(function () use ($admin, $data) {
            // Serialise proposals: one pending change at a time.
            if (RecipientAccountChange::where('status', 'pending')->lockForUpdate()->exists()) {
                throw ValidationException::withMessages(['accountNumber' => 'Masih ada usulan rekening yang menunggu keputusan. Batalkan atau putuskan dulu.']);
            }
            $change = (new RecipientAccountChange)->forceFill([
                'bank_name' => $data['bankName'], 'account_number' => $data['accountNumber'], 'account_holder' => $data['accountHolder'],
                'status' => 'pending', 'proposed_by' => $admin->id,
            ]);
            $change->save();
            Audit::record('admin.recipient_proposed', $admin, $change, self::masked($change));

            return $change;
        });
    }

    public function decide(User $owner, RecipientAccountChange $change, bool $approve, ?string $note): RecipientAccountChange
    {
        return DB::transaction(function () use ($owner, $change, $approve, $note) {
            $locked = RecipientAccountChange::whereKey($change->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'pending') {
                throw ValidationException::withMessages(['decision' => 'Usulan ini sudah diputuskan.']);
            }
            if (! $owner->isOwner() || $locked->proposed_by === $owner->id) {
                throw ValidationException::withMessages(['decision' => 'Rekening harus disetujui pengantin lain, bukan pengusulnya.']);
            }
            if ($approve) {
                RecipientAccountChange::where('status', 'approved')->lockForUpdate()->get()
                    ->each(fn (RecipientAccountChange $old) => $old->forceFill(['status' => 'superseded'])->save());
            }
            $locked->forceFill([
                'status' => $approve ? 'approved' : 'rejected', 'decided_by' => $owner->id, 'decided_at' => now(),
                'decision_note' => $note === null ? null : mb_substr($note, 0, 500),
            ])->save();
            Audit::record($approve ? 'admin.recipient_approved' : 'admin.recipient_rejected', $owner, $locked, self::masked($locked));

            return $locked;
        });
    }

    public function cancel(User $admin, RecipientAccountChange $change): void
    {
        DB::transaction(function () use ($admin, $change) {
            $locked = RecipientAccountChange::whereKey($change->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'pending' || $locked->proposed_by !== $admin->id) {
                throw ValidationException::withMessages(['decision' => 'Hanya pengusul yang bisa membatalkan usulan yang masih menunggu.']);
            }
            $locked->forceFill(['status' => 'cancelled', 'decided_by' => $admin->id, 'decided_at' => now()])->save();
            Audit::record('admin.recipient_cancelled', $admin, $locked, self::masked($locked));
        });
    }

    /** @return array<string, string> */
    public static function masked(RecipientAccountChange $change): array
    {
        return ['bank' => $change->bank_name, 'account' => '…'.substr($change->account_number, -4)];
    }
}
