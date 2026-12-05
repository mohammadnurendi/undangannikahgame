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
use Illuminate\Support\Facades\Storage;

/**
 * Moves PUBLISHED CMS content between environments (local → staging → production) without touching guests,
 * gifts or memories:  content:export <dir>   then on the target:   content:import <dir> --admin=<email>
 * The bundle holds each published section + the files it references (sha256 in the manifest). Import validates
 * every file again like a dashboard upload, reuses identical assets, remaps asset ids and saves DRAFTS only:
 * the owner checks "Pratinjau di game" and publishes on the target. Bundles may contain private photos and
 * licensed music: keep them out of git and delete them after the import.
 */
class ContentBundle extends Command
{
    protected $signature = 'content:bundle {action : export|import} {dir : Folder bundel} {--admin= : Email admin (import)}';

    protected $description = 'Ekspor/impor konten CMS yang sudah dipublikasikan (beserta media) antar environment; impor = draf';

    public function handle(ContentAssets $assets, ContentStore $store): int
    {
        return match ($this->argument('action')) {
            'export' => $this->export((string) $this->argument('dir')),
            'import' => $this->import((string) $this->argument('dir'), $assets, $store),
            default => $this->fail('Aksi harus export atau import.'),
        };
    }

    private function export(string $dir): int
    {
        if (file_exists($dir) && (new \FilesystemIterator($dir))->valid()) {
            $this->error('Folder tujuan harus belum ada atau kosong.');

            return self::FAILURE;
        }
        @mkdir($dir.'/assets', 0700, true);
        $disk = Storage::disk(config('wedding.content.disk'));
        $manifest = ['format' => 1, 'sections' => [], 'assets' => []];
        foreach (ContentSection::with('published')->whereNotNull('published_revision_id')->orderBy('key')->get() as $section) {
            $data = ContentSchema::fill($section->key, $section->published->data);
            $manifest['sections'][$section->key] = $data;
            foreach (ContentSchema::assetIds($section->key, $data) as $id) {
                $asset = ContentAsset::findOrFail($id);
                $file = 'assets/'.$asset->id.'.'.pathinfo($asset->storage_key, PATHINFO_EXTENSION);
                file_put_contents($dir.'/'.$file, $disk->readStream($asset->storage_key));
                $manifest['assets'][$asset->id] = ['kind' => $asset->kind, 'file' => $file, 'sha256' => hash_file('sha256', $dir.'/'.$file)];
            }
        }
        file_put_contents($dir.'/manifest.json', json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $this->info(count($manifest['sections']).' bagian, '.count($manifest['assets']).' berkas → '.$dir);

        return self::SUCCESS;
    }

    private function import(string $dir, ContentAssets $assets, ContentStore $store): int
    {
        $dir = realpath($dir);
        $admin = User::where('email', strtolower((string) $this->option('admin')))->first();
        $manifest = $dir === false ? null : json_decode((string) @file_get_contents($dir.'/manifest.json'), true);
        if (! is_array($manifest) || ($manifest['format'] ?? null) !== 1 || ! is_array($manifest['sections'] ?? null) || ! is_array($manifest['assets'] ?? null)) {
            $this->error('manifest.json bundel tidak valid.');

            return self::FAILURE;
        }
        if ($admin === null || ! $admin->isAdmin()) {
            $this->error('Isi --admin dengan email akun admin yang terdaftar.');

            return self::FAILURE;
        }
        $unknown = array_diff(array_keys($manifest['sections']), ContentSection::pluck('key')->all());
        if ($unknown !== []) {
            $this->error('Bagian tidak dikenal: '.implode(', ', $unknown));

            return self::FAILURE;
        }

        // Check every file before changing anything.
        $files = [];
        foreach ($manifest['assets'] as $id => $meta) {
            $path = realpath($dir.'/'.($meta['file'] ?? ''));
            if (! is_string($id) || ! in_array($meta['kind'] ?? null, ['image', 'audio', 'video'], true) || $path === false
                || ! str_starts_with($path, $dir.DIRECTORY_SEPARATOR) || ! hash_equals((string) ($meta['sha256'] ?? ''), (string) hash_file('sha256', $path))) {
                $this->error("Berkas bundel tidak valid atau berubah: {$id}");

                return self::FAILURE;
            }
            $files[$id] = [$path, $meta['kind'], $meta['sha256']];
        }

        $map = [];
        foreach ($files as $id => [$path, $kind, $sha]) {
            $existing = ContentAsset::where('kind', $kind)->where('sha256', $sha)->first();
            try {
                $map[$id] = $existing->id ?? $assets->store($admin, new UploadedFile($path, basename($path), null, null, true), $kind)->id;
            } catch (ApiException $e) {
                $this->error("{$id}: {$e->getMessage()}");

                return self::FAILURE;
            }
        }

        foreach ($manifest['sections'] as $key => $data) {
            $data = (array) $data;
            array_walk_recursive($data, function (&$value) use ($map) {
                if (is_string($value) && isset($map[$value])) {
                    $value = $map[$value];
                }
            });
            $row = ContentSection::with('draft')->findOrFail($key);
            $form = ContentSchema::toForm($key, ContentSchema::fill($key, $data));
            if ($row->draft !== null && ContentSchema::validate($key, $form) === $row->draft->data) {
                $this->line("{$key}: draf sudah sama.");

                continue;
            }
            $store->saveDraft($admin, $key, $form, $row->lock_version);
            $this->line("{$key}: draf disimpan.");
        }
        $this->info(count($map).' berkas siap. Belum dipublikasikan: periksa Pratinjau di game, lalu Publikasikan per bagian.');

        return self::SUCCESS;
    }
}
