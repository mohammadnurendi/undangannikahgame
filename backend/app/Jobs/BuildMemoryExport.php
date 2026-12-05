<?php

namespace App\Jobs;

use App\Admin\MemoryDirectory;
use App\Memory\MediaResponse;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryExport;
use App\Models\MemoryVersion;
use App\Support\Audit;
use App\Support\Csv;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Builds a private ZIP of memories on the database queue. Media are added from disk with STORE
 * (already compressed; ZipArchive reads each file at close, nothing is held in PHP memory). The archive is
 * written to a .part file and renamed only when complete, so a half-written ZIP is never downloadable.
 * Includes manifest.csv (unique IDs, sanitized names, metadata) and, for wishes, ucapan.csv.
 */
class BuildMemoryExport implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout;

    public bool $failOnTimeout = true;

    public function __construct(public string $exportId)
    {
        $this->timeout = (int) config('wedding.memories.exports.timeout_seconds');
    }

    public function handle(): void
    {
        $claimed = MemoryExport::whereKey($this->exportId)->where('status', 'queued')->update(['status' => 'running', 'started_at' => now()]);
        if ($claimed === 0) {
            return;
        }
        $export = MemoryExport::findOrFail($this->exportId);
        $disk = Storage::disk(config('wedding.memories.disk'));
        $dir = config('wedding.memories.export_dir');
        $key = $export->archiveKey();
        $part = "{$key}.part";
        $manifest = "{$key}.manifest.part";
        $wishes = "{$key}.wishes.part";
        $zip = new ZipArchive;
        $csv = null;
        $textCsv = null;

        try {
            $disk->makeDirectory($dir);
            $query = $this->memories($export);
            $bytes = (int) (clone $query)->reorder()->sum('v.bytes');
            $free = @disk_free_space($disk->path($dir));
            $margin = (int) config('wedding.memories.disk_free_margin_bytes');
            if ($free === false || $free < $bytes * 1.1 + $margin) {
                throw new RuntimeException('Ruang disk server tidak cukup untuk membuat ZIP.');
            }

            if ($zip->open($disk->path($part), ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('ZIP tidak dapat dibuat.');
            }
            $csv = $this->openCsv($disk->path($manifest));
            $textCsv = $export->kind === 'all' ? $this->openCsv($disk->path($wishes)) : null;
            $count = 0;
            $missing = 0;
            $writtenBytes = 0;
            foreach ($query->cursor() as $memory) {
                [$file, $added] = $this->addMedia($disk, $zip, $memory, $count + $missing + 1);
                if ($added) {
                    $count++;
                    $writtenBytes += (int) $memory->getAttribute('bytes');
                    if ($free < $writtenBytes * 1.1 + $margin) {
                        throw new RuntimeException('Ruang disk server tidak cukup untuk membuat ZIP.');
                    }
                } else {
                    $missing++;
                }

                $row = [
                    $file, $memory->id, $memory->guest_profile_id, $memory->getAttribute('display_name'), $memory->kind, $memory->getAttribute('version_no'),
                    CarbonImmutable::parse($memory->getAttribute('submitted_at'), 'UTC')->setTimezone(config('wedding.display_timezone'))->format('Y-m-d H:i'),
                    $memory->getAttribute('duration_ms') === null ? null : round($memory->getAttribute('duration_ms') / 1000, 1),
                    $memory->getAttribute('bytes'), $memory->getAttribute('mime'),
                    $memory->getAttribute('width') ? $memory->getAttribute('width').'x'.$memory->getAttribute('height') : null,
                    $memory->getAttribute('sha256'), $memory->getAttribute('body'), $added ? 'tersedia' : 'berkas hilang',
                ];
                $this->writeCsvRow($csv, $row);
                if (is_resource($textCsv) && $memory->kind === 'text') {
                    $this->writeCsvRow($textCsv, $row);
                }
            }
            fclose($csv);
            if (is_resource($textCsv)) {
                fclose($textCsv);
                if (! $zip->addFile($disk->path($wishes), 'ucapan.csv')) {
                    throw new RuntimeException('Ucapan tidak dapat ditambahkan ke ZIP.');
                }
            }
            if (! $zip->addFile($disk->path($manifest), $export->kind === 'text' ? 'ucapan.csv' : 'manifest.csv') || ! $zip->close()) {
                throw new RuntimeException('ZIP tidak dapat ditulis.');
            }

            // A privacy deletion or stale-job recovery may have cancelled this export while it was building.
            DB::transaction(function () use ($export, $disk, $part, $key, $count, $missing) {
                $running = MemoryExport::whereKey($export->id)->where('status', 'running')->lockForUpdate()->first();
                if ($running === null) {
                    return;
                }
                $actualBytes = filesize($disk->path($part));
                if ($actualBytes === false || ! $disk->move($part, $key)) {
                    throw new RuntimeException('ZIP tidak dapat disimpan.');
                }
                $running->forceFill([
                    'status' => 'ready', 'file_count' => $count, 'bytes' => $actualBytes, 'storage_key' => $key,
                    'finished_at' => now(), 'expires_at' => now()->addHours((int) config('wedding.memories.exports.ttl_hours')),
                    'error' => $missing > 0 ? "{$missing} berkas tidak ditemukan di disk dan dilewati (lihat manifest)." : null,
                ])->save();
                Audit::record('admin.memory_export_ready', $running->user, $running, ['kind' => $running->kind, 'files' => $count, 'missing' => $missing]);
            });
        } catch (Throwable $e) {
            unset($zip);
            $disk->delete($key);
            $this->markFailed($e::class === RuntimeException::class ? $e->getMessage() : 'Gagal membuat ZIP.', $e::class);
        } finally {
            if (is_resource($csv)) {
                fclose($csv);
            }
            if (is_resource($textCsv)) {
                fclose($textCsv);
            }
            $disk->delete([$part, $manifest, $wishes]);
        }
    }

    public function failed(?Throwable $e): void
    {
        $this->markFailed('Pembuatan ZIP terhenti. Coba lagi.', $e === null ? self::class : $e::class);
    }

    private function markFailed(string $message, string $errorClass): void
    {
        MemoryExport::whereKey($this->exportId)->whereIn('status', ['queued', 'running'])
            ->update(['status' => 'failed', 'finished_at' => now(), 'error' => $message]);
        Log::error('memories.export_failed', ['export' => $this->exportId, 'error' => $errorClass]);
    }

    /** @return array{string|null, bool} entry name and whether this memory is included */
    private function addMedia(Filesystem $disk, ZipArchive $zip, Memory $memory, int $number): array
    {
        if ($memory->kind === 'text') {
            return [null, true];
        }

        $version = (new MemoryVersion)->forceFill([
            'container' => $memory->getAttribute('container'), 'mime' => $memory->getAttribute('mime'), 'storage_key' => $memory->getAttribute('storage_key'),
        ]);
        $guest = (new GuestProfile)->forceFill(['display_name' => $memory->getAttribute('display_name')]);
        $file = MediaResponse::filename($memory->kind, $guest, $number, $version);
        $path = $version->storage_key ? $disk->path($version->storage_key) : null;
        if ($path === null || ! is_file($path)) {
            return [$file, false];
        }
        if (! $zip->addFile($path, $file) || ! $zip->setCompressionName($file, ZipArchive::CM_STORE)) {
            throw new RuntimeException('Berkas kenangan tidak dapat ditambahkan ke ZIP.');
        }

        return [$file, true];
    }

    /** @return resource */
    private function openCsv(string $path)
    {
        $csv = fopen($path, 'wb');
        if ($csv === false) {
            throw new RuntimeException('Manifest tidak dapat dibuat.');
        }
        try {
            if (fwrite($csv, "\u{FEFF}") !== 3) {
                throw new RuntimeException('Manifest tidak dapat ditulis.');
            }
            $this->writeCsvRow($csv, ['file', 'memory_id', 'guest_id', 'nama_tamu', 'jenis', 'versi', 'dikirim_wib', 'durasi_detik', 'ukuran_byte', 'mime', 'resolusi', 'sha256', 'ucapan', 'status']);
        } catch (Throwable $e) {
            fclose($csv);

            throw $e;
        }

        return $csv;
    }

    /**
     * @param  resource  $csv
     * @param  list<mixed>  $row
     */
    private function writeCsvRow($csv, array $row): void
    {
        if (fputcsv($csv, array_map([Csv::class, 'cell'], $row), ',', '"', '') === false) {
            throw new RuntimeException('Manifest tidak dapat ditulis.');
        }
    }

    /** @return Builder<Memory> */
    private function memories(MemoryExport $export): Builder
    {
        $query = MemoryDirectory::query($export->kind, (array) ($export->scope['filters'] ?? []), [
            isset($export->scope['range'][0]) ? CarbonImmutable::parse($export->scope['range'][0]) : null,
            isset($export->scope['range'][1]) ? CarbonImmutable::parse($export->scope['range'][1]) : null,
        ])->addSelect(['v.storage_key', 'v.container', 'v.sha256']);
        if (isset($export->scope['ids'])) {
            $query->whereIn('memories.id', (array) $export->scope['ids']);
        }

        return $query;
    }
}
