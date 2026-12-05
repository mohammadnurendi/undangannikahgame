<?php

namespace App\Console\Commands;

use App\Models\Memory;
use App\Models\MemoryExport;
use App\Models\MemoryVersion;
use Illuminate\Console\Command;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\UnableToRetrieveMetadata;

/**
 * Recovery for interrupted work (scheduled every 10 minutes): releases stale upload reservations, deletes
 * abandoned temp files, files of replaced versions, files no version points to, and expired/stuck ZIPs.
 * Only files older than the stale window are touched, so an upload in progress is never removed.
 */
class MemoriesCleanup extends Command
{
    protected $signature = 'wedding:memories-cleanup';

    protected $description = 'Lepaskan reservasi upload macet dan hapus berkas sementara, yatim, lama, serta ZIP kedaluwarsa';

    public function handle(): int
    {
        $disk = Storage::disk(config('wedding.memories.disk'));
        $stale = now()->subMinutes((int) config('wedding.memories.stale_minutes'));
        $counts = [];

        $counts['reservations'] = Memory::whereNotNull('pending_key')->where('pending_since', '<', $stale)
            ->update(['pending_key' => null, 'pending_bytes' => 0, 'pending_since' => null]);

        $counts['temp_files'] = $this->deleteOld($disk, $this->listFiles($disk, config('wedding.memories.tmp_dir'), false), $stale->getTimestamp());

        $counts['replaced_files'] = 0;
        MemoryVersion::whereIn('status', ['replaced', 'deleted'])->whereNotNull('storage_key')->each(function (MemoryVersion $version) use ($disk, &$counts) {
            if ($disk->delete((string) $version->storage_key)) {
                $version->forceFill(['storage_key' => null])->save();
                $counts['replaced_files']++;
            }
        });

        $known = array_flip(MemoryVersion::whereNotNull('storage_key')->pluck('storage_key')->all());
        $orphans = array_filter($this->listFiles($disk, config('wedding.memories.dir'), true), fn (string $file) => ! isset($known[$file]));
        $counts['orphan_files'] = $this->deleteOld($disk, $orphans, $stale->getTimestamp());

        $counts['expired_exports'] = 0;
        $abandoned = now()->subHours(2);
        MemoryExport::where(fn ($q) => $q
            ->where(fn ($w) => $w->where('status', 'ready')->where('expires_at', '<', now()))
            ->orWhere(fn ($w) => $w->where('status', 'queued')->where('created_at', '<', $abandoned))
            ->orWhere(fn ($w) => $w->where('status', 'running')->whereRaw('COALESCE(started_at, created_at) < ?', [$abandoned])))
            ->eachById(function (MemoryExport $export) use ($disk, &$counts) {
                $expired = $export->status === 'ready';
                $changed = MemoryExport::whereKey($export->id)->where('status', $export->status)->update([
                    'status' => $expired ? 'expired' : 'failed', 'storage_key' => null,
                    'error' => $expired ? null : 'Proses terhenti dan dibatalkan.',
                ]);
                if ($changed !== 0) {
                    $key = $export->archiveKey();
                    $disk->delete(array_filter([$export->storage_key, $key, "{$key}.part", "{$key}.manifest.part", "{$key}.wishes.part"]));
                    $counts['expired_exports']++;
                }
            });
        // A worker can die between renaming an archive and committing its storage key. Private scratch
        // files can also survive a timeout, a failed removal, or an administrator account deletion.
        $activeArchives = MemoryExport::whereIn('status', ['queued', 'running', 'ready'])->get();
        $readyKeys = array_flip($activeArchives->pluck('storage_key')->filter()->all());
        $inFlightIds = array_flip($activeArchives->whereIn('status', ['queued', 'running'])->pluck('id')->all());
        $orphanExports = array_filter($this->listFiles($disk, config('wedding.memories.export_dir'), false), function (string $path) use ($readyKeys, $inFlightIds) {
            $id = explode('.', basename($path), 2)[0];

            return ! isset($readyKeys[$path]) && ! isset($inFlightIds[$id]);
        });
        $counts['orphan_exports'] = $this->deleteOld($disk, $orphanExports, $abandoned->getTimestamp());

        Log::info('memories.cleanup', $counts);
        $this->info(collect($counts)->map(fn ($n, $k) => "{$k}={$n}")->implode(' '));

        return self::SUCCESS;
    }

    /**
     * Lists files with plain readdir(). PHP's SPL directory iterators (used by Flysystem's listing) were
     * observed to return only part of a large directory on the Docker Desktop 9p bind mount (90 of 601),
     * which would hide orphans from this cleanup; readdir() returned every entry. Paths are disk-relative.
     *
     * @return list<string>
     */
    private function listFiles(Filesystem $disk, string $dir, bool $recursive): array
    {
        $base = rtrim($disk->path($dir), '/');
        $handle = is_dir($base) ? @opendir($base) : false;
        if ($handle === false) {
            return [];
        }
        $files = [];
        while (($entry = readdir($handle)) !== false) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $relative = $dir.'/'.$entry;
            if (is_dir("{$base}/{$entry}")) {
                $recursive && array_push($files, ...$this->listFiles($disk, $relative, true));
            } else {
                $files[] = $relative;
            }
        }
        closedir($handle);

        return $files;
    }

    /** @param  array<int, string>  $files */
    private function deleteOld(Filesystem $disk, array $files, int $before): int
    {
        $deleted = 0;
        foreach ($files as $file) {
            try {
                $lastModified = $disk->lastModified($file);
            } catch (UnableToRetrieveMetadata $e) {
                if ($disk->exists($file)) {
                    throw $e;
                }

                continue; // a worker or another cleanup already removed this file
            }
            if ($lastModified < $before && $disk->delete($file)) {
                $deleted++;
            }
        }

        return $deleted;
    }
}
