<?php

namespace App\Memory;

use App\Models\GuestProfile;
use App\Models\MemoryVersion;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;

/**
 * Private media responses: BinaryFileResponse streams from disk and answers HTTP Range requests (206)
 * so players can seek without loading the whole file. Never cached, never sniffed, never a public URL.
 */
class MediaResponse
{
    public static function make(MemoryVersion $version, bool $download = false, ?string $filename = null): BinaryFileResponse
    {
        $path = $version->storage_key ? Storage::disk(config('wedding.memories.disk'))->path($version->storage_key) : null;
        abort_unless($path !== null && is_file($path), 404);

        $response = new BinaryFileResponse($path, 200, [
            'Content-Type' => (string) $version->mime,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ], false, null, false, false);
        $name = $filename ?? 'kenangan.'.$version->extension();
        $response->setContentDisposition($download ? ResponseHeaderBag::DISPOSITION_ATTACHMENT : ResponseHeaderBag::DISPOSITION_INLINE, $name, Str::ascii($name));

        return $response;
    }

    /** "VN_Budi_Santoso_0001.webm": ASCII, no path characters, extension from the real container. */
    public static function filename(string $kind, ?GuestProfile $profile, int $number, MemoryVersion $version): string
    {
        $prefix = ['audio' => 'VN', 'video' => 'VIDEO', 'text' => 'UCAPAN'][$kind];
        $name = trim((string) preg_replace('/[^A-Za-z0-9]+/', '_', Str::ascii((string) $profile?->display_name)), '_');
        $name = substr($name !== '' ? $name : 'Tamu', 0, 40);

        return sprintf('%s_%s_%04d.%s', $prefix, $name, $number, $version->extension());
    }
}
