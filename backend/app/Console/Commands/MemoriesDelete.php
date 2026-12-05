<?php

namespace App\Console\Commands;

use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryExport;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Deletes a guest's memories on their request (ADMIN_RUNBOOK.md). Files and rows are removed; the audit
 * log keeps only that a deletion happened. Profile, RSVP and journey are not touched.
 */
class MemoriesDelete extends Command
{
    protected $signature = 'wedding:memories-delete {profile : Guest ID} {--kind=all : text, audio, video or all} {--force : Tanpa konfirmasi}';

    protected $description = 'Hapus kenangan seorang tamu atas permintaannya (tidak bisa dibatalkan)';

    public function handle(): int
    {
        $profile = GuestProfile::find($this->argument('profile'));
        $kind = (string) $this->option('kind');
        if ($profile === null || ! in_array($kind, [...Memory::KINDS, 'all'], true)) {
            $this->error('Guest ID atau jenis tidak dikenal.');

            return self::FAILURE;
        }
        if (! $this->option('force') && ! $this->confirm('Hapus permanen kenangan jenis ini milik profil tersebut dan batalkan ZIP yang mungkin memuatnya?')) {
            return self::FAILURE;
        }

        [$count, $files, $archives] = DB::transaction(function () use ($profile, $kind) {
            // Follow upload lock order. Queuing a new ZIP also takes the storage lock.
            MemoryExport::lockAdmission();
            GuestProfile::whereKey($profile->id)->lockForUpdate()->firstOrFail();
            $memories = Memory::with('versions')->where('guest_profile_id', $profile->id)
                ->when($kind !== 'all', fn ($q) => $q->where('kind', $kind))->lockForUpdate()->get();
            if ($memories->isEmpty()) {
                return [0, [], []];
            }

            $kinds = $memories->pluck('kind')->all();
            $files = $memories->flatMap(fn (Memory $m) => $m->versions->pluck('storage_key'))->filter()->values()->all();
            $exports = MemoryExport::whereIn('kind', [...$kinds, 'all'])->whereIn('status', ['queued', 'running', 'ready'])->lockForUpdate()->get();
            $archives = [];
            foreach ($exports as $export) {
                $archives[] = $export->storage_key ?? $export->archiveKey();
                $export->forceFill([
                    'status' => 'failed', 'storage_key' => null, 'finished_at' => now(), 'expires_at' => null,
                    'error' => 'ZIP dibatalkan karena ada penghapusan kenangan. Buat ZIP baru bila diperlukan.',
                ])->save();
            }
            Memory::whereIn('id', $memories->pluck('id'))->delete(); // versions cascade
            Audit::record('system.memories_deleted', null, $profile, ['kinds' => $kinds, 'cancelled_exports' => count($archives)]);

            return [$memories->count(), $files, $archives];
        }, 3);

        if ($count === 0) {
            $this->info('Tidak ada kenangan untuk dihapus.');

            return self::SUCCESS;
        }
        if (! Storage::disk(config('wedding.memories.disk'))->delete([...$files, ...$archives])) {
            $this->error('Akses sudah dicabut, tetapi sebagian berkas belum terhapus. Jalankan pembersihan kenangan untuk memeriksa sisanya.');

            return self::FAILURE;
        }
        $this->info("Kenangan dihapus: {$count}. ZIP dibatalkan: ".count($archives).'.');

        return self::SUCCESS;
    }
}
