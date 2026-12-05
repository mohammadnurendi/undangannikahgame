<?php

namespace App\Console\Commands;

use App\Content\ContentAssets;
use App\Content\ContentSchema;
use App\Content\ContentStore;
use App\Exceptions\ApiException;
use App\Models\ContentAsset;
use App\Models\ContentSection;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;

/**
 * Imports the owner's final media pack (manifest.json: photos, video, music) into CMS storage and saves
 * DRAFTS of the Galeri and Audio sections (never publishes). Idempotent: files already imported (same sha256)
 * are reused and an unchanged draft is not saved again. Files go through the same validation as dashboard
 * uploads; paths outside the pack are refused. Media never enters the repository.
 */
class ImportContentMedia extends Command
{
    protected $signature = 'content:import-media {dir : Folder paket media (berisi manifest.json)} {--admin= : Email admin pemilik impor (untuk audit)}';

    protected $description = 'Impor foto/video galeri dan dua musik latar dari paket media owner ke draf CMS (tanpa publikasi)';

    public function handle(ContentAssets $assets, ContentStore $store): int
    {
        $dir = realpath((string) $this->argument('dir'));
        $admin = User::where('email', strtolower((string) $this->option('admin')))->first();
        if ($dir === false || ! is_file($dir.'/manifest.json')) {
            $this->error('manifest.json tidak ditemukan di folder itu.');

            return self::FAILURE;
        }
        if ($admin === null || ! $admin->isAdmin()) {
            $this->error('Isi --admin dengan email akun admin yang terdaftar.');

            return self::FAILURE;
        }
        $manifest = json_decode((string) file_get_contents($dir.'/manifest.json'), true);
        if (! is_array($manifest) || ! isset($manifest['photos'], $manifest['music']) || ! is_array($manifest['photos'])) {
            $this->error('manifest.json tidak valid.');

            return self::FAILURE;
        }

        $stats = ['baru' => 0, 'dipakai_ulang' => 0];
        $import = function (string $relative, string $kind) use ($dir, $assets, $admin, &$stats): string {
            $path = realpath($dir.'/'.$relative);
            if ($path === false || ! str_starts_with($path, $dir.DIRECTORY_SEPARATOR) || ! is_file($path)) {
                throw new \RuntimeException("Berkas di luar paket atau tidak ada: {$relative}");
            }
            $existing = ContentAsset::where('kind', $kind)->where('sha256', hash_file('sha256', $path))->first();
            if ($existing !== null) {
                $stats['dipakai_ulang']++;

                return $existing->id;
            }
            try {
                $asset = $assets->store($admin, new UploadedFile($path, basename($path), null, null, true), $kind);
            } catch (ApiException $e) {
                throw new \RuntimeException("{$relative}: {$e->getMessage()}");
            }
            $stats['baru']++;

            return $asset->id;
        };

        try {
            $photos = collect($manifest['photos'])->sortBy('order')->values()->map(fn (array $p) => [
                'image' => $import((string) $p['file'], 'image'), 'alt' => mb_substr((string) ($p['alt'] ?? 'Foto prewedding'), 0, 200), 'caption' => null,
            ])->all();
            $video = $manifest['video'] ?? null;
            $gallery = ['items' => $photos, 'video' => null, 'videoPoster' => null, 'videoCaption' => null];
            if (is_array($video)) {
                $gallery['video'] = $import((string) $video['file'], 'video');
                $gallery['videoPoster'] = isset($video['poster']) ? $import((string) $video['poster'], 'image') : null;
                $gallery['videoCaption'] = mb_substr((string) ($video['title'] ?? ''), 0, 120) ?: null;
            }
            $tracks = array_values($manifest['music']);
            $music = ['music' => isset($tracks[0]) ? $import((string) $tracks[0]['file'], 'audio') : null,
                'musicGame' => isset($tracks[1]) ? $import((string) $tracks[1]['file'], 'audio') : null];
        } catch (\RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->draft($store, $admin, 'gallery', $gallery);
        $this->draft($store, $admin, 'audio', $music);
        $this->info("Aset: {$stats['baru']} baru, {$stats['dipakai_ulang']} dipakai ulang. Belum dipublikasikan.");
        $this->line('Buka dashboard → Galeri / Audio & Sambutan → Pratinjau di game, lalu Publikasikan setelah disetujui owner.');

        return self::SUCCESS;
    }

    /** @param  array<string, mixed>  $changes */
    private function draft(ContentStore $store, User $admin, string $section, array $changes): void
    {
        $row = ContentSection::with(['draft', 'published'])->findOrFail($section);
        $current = $row->draft ?? $row->published;
        $base = ContentSchema::toForm($section, $current === null ? ContentSchema::defaults($section) : $current->data);
        foreach ($changes as $key => $value) {
            Arr::set($base, $key, $value);
        }
        if ($row->draft !== null && ContentSchema::validate($section, $base) === $row->draft->data) {
            $this->line("Draf {$section} sudah sama (versi {$row->draft->version}), tidak disimpan ulang.");

            return;
        }
        $saved = $store->saveDraft($admin, $section, $base, $row->lock_version);
        $this->line("Draf {$section} disimpan (versi ".ContentSection::with('draft')->findOrFail($saved->key)->draft?->version.').');
    }
}
