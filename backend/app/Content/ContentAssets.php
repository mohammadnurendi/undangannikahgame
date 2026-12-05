<?php

namespace App\Content;

use App\Exceptions\ApiException;
use App\Memory\MediaProbe;
use App\Models\ContentAsset;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Uploads for invitation content. Checked by content (never by name or client MIME), size and dimension
 * limits compiled in config; stored privately under a random key. No transcoding on the request path.
 */
class ContentAssets
{
    public function __construct(private readonly MediaProbe $probe) {}

    public function store(User $admin, UploadedFile $file, string $kind): ContentAsset
    {
        $path = (string) $file->getRealPath();
        $limits = config(['image' => 'wedding.content.images', 'audio' => 'wedding.content.audio', 'video' => 'wedding.content.video'][$kind]);
        $bytes = (int) $file->getSize();
        if ($bytes <= 0) {
            throw new ApiException(422, 'MEDIA_INVALID', 'Berkas kosong.');
        }
        if ($bytes > $limits['max_bytes']) {
            throw new ApiException(413, 'MEDIA_TOO_LARGE', 'Ukuran maksimal '.intdiv($limits['max_bytes'], 1000).' KB.');
        }
        $mime = (string) (new \finfo(FILEINFO_MIME_TYPE))->file($path);
        if (! in_array($mime, $limits['mimes'], true)) {
            throw new ApiException(422, 'MEDIA_INVALID', ['image' => 'Foto harus JPG, PNG, atau WebP.', 'audio' => 'Audio harus MP3, OGG, atau M4A.', 'video' => 'Video harus MP4 (H.264).'][$kind]);
        }

        $meta = ['width' => null, 'height' => null, 'duration_ms' => null];
        if ($kind === 'image') {
            $size = @getimagesize($path);
            $min = min($size[0] ?? 0, $size[1] ?? 0);
            $max = max($size[0] ?? 0, $size[1] ?? 0);
            if ($size === false || $min < $limits['min_side'] || $max > $limits['max_side']) {
                throw new ApiException(422, 'MEDIA_INVALID', "Ukuran foto harus antara {$limits['min_side']} dan {$limits['max_side']} piksel per sisi.");
            }
            $meta = ['width' => $size[0], 'height' => $size[1], 'duration_ms' => null];
        } elseif ($kind === 'video') {
            $meta = $this->probe->galleryVideo($path);
        } else {
            $ms = $this->probe->audioFile($path);
            if ($ms > $limits['max_seconds'] * 1000) {
                throw new ApiException(422, 'MEDIA_INVALID', "Durasi audio maksimal {$limits['max_seconds']} detik.");
            }
            $meta['duration_ms'] = $ms;
        }

        $extension = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'audio/mpeg' => 'mp3', 'audio/ogg' => 'ogg', 'audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'video/mp4' => 'mp4'][$mime];
        $key = trim((string) config('wedding.content.dir'), '/').'/'.Str::random(40).'.'.$extension;
        $disk = Storage::disk((string) config('wedding.content.disk'));
        $disk->putFileAs(dirname($key), $file, basename($key));
        try {
            $asset = (new ContentAsset)->forceFill([
                'kind' => $kind, 'storage_key' => $key, 'mime' => $mime === 'audio/x-m4a' ? 'audio/mp4' : $mime, 'bytes' => $bytes, ...$meta,
                'sha256' => hash_file('sha256', $path),
                'original_name' => mb_substr((string) preg_replace('/[^\pL\pN._ -]+/u', '', $file->getClientOriginalName()), 0, 120) ?: null,
                'uploaded_by' => $admin->id,
            ]);
            $asset->save();
        } catch (\Throwable $e) {
            $disk->delete($key);
            throw $e;
        }
        Audit::record('admin.content_asset_uploaded', $admin, $asset, ['kind' => $kind, 'bytes' => $bytes]);

        return $asset;
    }
}
