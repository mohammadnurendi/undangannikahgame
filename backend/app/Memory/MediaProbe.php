<?php

namespace App\Memory;

use App\Exceptions\ApiException;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

/**
 * Validates an uploaded recording before it is accepted: magic bytes, then ffprobe (argument array,
 * no shell, time and memory limited) for container, streams, codecs, duration and resolution.
 * Paths are always our own random temp paths; nothing from the request reaches the command line.
 */
class MediaProbe
{
    private const SIGNATURES = ['webm' => "\x1A\x45\xDF\xA3", 'ogg' => 'OggS'];

    private const AUDIO_CODECS = ['opus', 'vorbis', 'aac'];

    private const VIDEO_CODECS = ['vp8', 'vp9', 'av1', 'h264', 'hevc'];

    /**
     * @return array{container: string, mime: string, codecs: string, duration_ms: int, width: int|null, height: int|null}
     */
    public function inspect(string $path, string $kind): array
    {
        $container = $this->sniff($path);
        $info = $this->ffprobe(['-show_format', '-show_streams'], $path);

        $format = (string) ($info['format']['format_name'] ?? '');
        $expected = ['webm' => 'matroska', 'ogg' => 'ogg', 'mp4' => 'mp4'][$container];
        if (! str_contains($format, $expected)) {
            $this->reject('Format berkas tidak sesuai isinya.');
        }

        $audio = $video = [];
        foreach ((array) ($info['streams'] ?? []) as $stream) {
            match ($stream['codec_type'] ?? null) {
                'audio' => $audio[] = $stream,
                'video' => $video[] = $stream,
                'data' => null,
                default => $this->reject('Berkas berisi jenis data yang tidak didukung.'),
            };
        }

        if ($kind === 'audio' && (count($audio) !== 1 || $video !== [])) {
            $this->reject('Berkas ini bukan rekaman suara.');
        }
        if ($kind === 'video' && (count($video) !== 1 || count($audio) !== 1 || $container === 'ogg')) {
            $this->reject('Berkas harus berisi satu rekaman video dan satu rekaman suara.');
        }

        $codecs = [];
        foreach ($audio as $stream) {
            in_array($stream['codec_name'] ?? '', self::AUDIO_CODECS, true) || $this->reject('Codec suara tidak didukung.');
            $codecs[] = $stream['codec_name'];
        }
        $width = $height = null;
        foreach ($video as $stream) {
            in_array($stream['codec_name'] ?? '', self::VIDEO_CODECS, true) || $this->reject('Codec video tidak didukung.');
            $codecs[] = $stream['codec_name'];
            $width = (int) ($stream['width'] ?? 0);
            $height = (int) ($stream['height'] ?? 0);
            $max = (int) config('wedding.memories.kinds.video.max_side');
            if ($width < 64 || $height < 64 || $width > $max || $height > $max) {
                $this->reject('Resolusi video tidak didukung.');
            }
        }
        $durationMs = $this->durationMs($info, $path, array_column([...$audio, ...$video], 'index'));
        $limit = (int) config("wedding.memories.kinds.{$kind}.max_ms");
        if ($durationMs < (int) config('wedding.memories.min_duration_ms')) {
            $this->reject('Rekaman terlalu pendek.');
        }
        if ($durationMs > $limit) {
            $seconds = $limit / 1000;
            $this->reject("Rekaman lebih dari {$seconds} detik.");
        }
        $this->decodes($path);

        return [
            'container' => $container,
            'mime' => ($kind === 'audio' ? 'audio/' : 'video/').$container,
            'codecs' => implode(',', array_unique($codecs)),
            'duration_ms' => $durationMs,
            'width' => $width,
            'height' => $height,
        ];
    }

    /** Container from magic bytes; the browser's MIME type and file name are never trusted. */
    private function sniff(string $path): string
    {
        $head = (string) file_get_contents($path, false, null, 0, 12);
        foreach (self::SIGNATURES as $container => $magic) {
            if (str_starts_with($head, $magic)) {
                return $container;
            }
        }
        if (strlen($head) >= 8 && substr($head, 4, 4) === 'ftyp') {
            return 'mp4';
        }
        $this->reject('Format berkas tidak dikenali atau berkas rusak.');
    }

    /**
     * MediaRecorder WebM often has no duration header, so fall back to the last packet's timestamp.
     *
     * @param  array<string, mixed>  $info
     * @param  list<int>  $streamIndices
     */
    private function durationMs(array $info, string $path, array $streamIndices): int
    {
        $declared = (float) ($info['format']['duration'] ?? 0);
        $packets = $this->ffprobe(['-show_entries', 'packet=stream_index,pts_time,duration_time'], $path);
        $end = 0.0;
        foreach ((array) ($packets['packets'] ?? []) as $packet) {
            if (in_array($packet['stream_index'] ?? null, $streamIndices, true)) {
                $end = max($end, (float) ($packet['pts_time'] ?? 0) + (float) ($packet['duration_time'] ?? 0));
            }
        }
        if ($end <= 0) {
            $this->reject('Durasi rekaman tidak dapat dibaca. Berkas mungkin rusak.');
        }
        // Truncated file: the header promises more than the packets actually present.
        if ($declared > 0 && $declared - $end > 1.0) {
            $this->reject('Berkas rekaman rusak atau terpotong. Coba rekam ulang.');
        }

        return (int) round(max($declared, $end) * 1000);
    }

    /**
     * Decodes every frame (tiny files): undecodable streams fail with -xerror. Harmless warnings that real
     * MediaRecorder files can produce are not rejections. Never log untrusted decoder output.
     */
    private function decodes(string $path): void
    {
        $process = $this->run([
            config('wedding.memories.ffprobe.ffmpeg_binary'), '-v', 'error', '-nostdin', '-xerror',
            '-filter_threads', '1', '-threads', '2', '-protocol_whitelist', 'file', '-i', 'file:'.$path,
            '-threads', '1', '-f', 'null', '-',
        ]);
        if (trim($process->getErrorOutput()) !== '') {
            Log::info('memories.decode_warnings', ['exit' => $process->getExitCode()]);
        }
        if (! $process->isSuccessful()) {
            $this->reject('Berkas rekaman rusak atau terpotong. Coba rekam ulang.');
        }
    }

    /**
     * Voice note WebM/Ogg (Android/Chrome MediaRecorder: no duration, no cues) → M4A/AAC with the index up front.
     * Safari/iPhone and the dashboard on iPhone could not play those WebM files reliably (silent player); M4A plays
     * everywhere. Tiny bounded job (≤10 s mono) in the same sandbox as validation. False = keep the original.
     */
    public function toM4a(string $in, string $out): bool
    {
        $process = $this->run([
            config('wedding.memories.ffprobe.ffmpeg_binary'), '-v', 'error', '-nostdin', '-y', '-threads', '1',
            '-protocol_whitelist', 'file', '-i', 'file:'.$in, '-map', '0:a:0', '-vn', '-ac', '1',
            '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', '-f', 'mp4', 'file:'.$out,
        ]);
        if (! $process->isSuccessful()) {
            Log::warning('memories.audio_normalise_failed', ['exit' => $process->getExitCode()]);
        }

        return $process->isSuccessful() && is_file($out) && filesize($out) > 0;
    }

    /**
     * Duration (ms) of an invitation audio file (greeting line or music): exactly one audio stream, optionally
     * an embedded cover picture. Rejects with 422 MEDIA_INVALID otherwise. Same sandboxed ffprobe as memories.
     */
    public function audioFile(string $path): int
    {
        $info = $this->ffprobe(['-show_format', '-show_streams'], $path);
        $streams = (array) ($info['streams'] ?? []);
        $audio = array_filter($streams, fn ($s) => ($s['codec_type'] ?? '') === 'audio');
        $other = array_filter($streams, fn ($s) => ($s['codec_type'] ?? '') !== 'audio' && ! ($s['disposition']['attached_pic'] ?? 0));
        if (count($audio) !== 1 || $other !== []) {
            $this->reject('Berkas ini bukan berkas suara.');
        }
        $ms = (int) round((float) ($info['format']['duration'] ?? 0) * 1000);
        if ($ms <= 0) {
            $this->reject('Durasi berkas suara tidak terbaca.');
        }

        return $ms;
    }

    /**
     * Gallery prewedding video: one H.264 video stream, at most one AAC audio stream, bounded size and duration.
     * Same sandboxed ffprobe as memories; only probed, never transcoded.
     *
     * @return array{duration_ms: int, width: int, height: int}
     */
    public function galleryVideo(string $path): array
    {
        $info = $this->ffprobe(['-show_format', '-show_streams'], $path);
        $video = $audio = [];
        foreach ((array) ($info['streams'] ?? []) as $stream) {
            match ($stream['codec_type'] ?? null) {
                'video' => $video[] = $stream,
                'audio' => $audio[] = $stream,
                'data' => null,
                default => $this->reject('Berkas berisi jenis data yang tidak didukung.'),
            };
        }
        if (count($video) !== 1 || ($video[0]['codec_name'] ?? '') !== 'h264' || count($audio) > 1 || ($audio !== [] && ($audio[0]['codec_name'] ?? '') !== 'aac')) {
            $this->reject('Video harus MP4 H.264 (suara AAC).');
        }
        $limits = config('wedding.content.video');
        $width = (int) ($video[0]['width'] ?? 0);
        $height = (int) ($video[0]['height'] ?? 0);
        if ($width < 64 || $height < 64 || max($width, $height) > $limits['max_side']) {
            $this->reject('Resolusi video tidak didukung.');
        }
        $ms = (int) round((float) ($info['format']['duration'] ?? 0) * 1000);
        if ($ms <= 0 || $ms > $limits['max_seconds'] * 1000) {
            $this->reject("Durasi video maksimal {$limits['max_seconds']} detik.");
        }

        return ['duration_ms' => $ms, 'width' => $width, 'height' => $height];
    }

    /** @param  list<string>  $command */
    private function run(array $command): Process
    {
        if (is_executable('/usr/bin/prlimit')) {
            $limits = config('wedding.memories.ffprobe');
            $command = ['/usr/bin/prlimit', '--as='.$limits['memory_bytes'], '--cpu='.$limits['timeout_seconds'], '--', ...$command];
        }
        // MALLOC_ARENA_MAX: glibc reserves 64 MB of address space per thread arena, which made decoding fail
        // randomly under the prlimit address-space cap; two arenas keep the cap meaningful and stable.
        $process = new Process($command, null, ['MALLOC_ARENA_MAX' => '2'], null, (float) config('wedding.memories.ffprobe.timeout_seconds'));
        $process->run();

        return $process;
    }

    /**
     * @param  list<string>  $options
     * @return array<string, mixed>
     */
    private function ffprobe(array $options, string $path): array
    {
        $process = $this->run([config('wedding.memories.ffprobe.binary'), '-v', 'error', '-hide_banner', '-protocol_whitelist', 'file', ...$options, '-of', 'json', 'file:'.$path]);
        $json = json_decode($process->getOutput(), true);
        if (! $process->isSuccessful() || ! is_array($json)) {
            $this->reject('Berkas rekaman rusak atau tidak dapat dibaca.');
        }

        return $json;
    }

    private function reject(string $message): never
    {
        throw new ApiException(422, 'MEDIA_INVALID', $message);
    }
}
