<?php

namespace App\Memory;

use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryVersion;
use App\Models\WeddingSetting;
use App\Support\Audit;
use App\Support\WeddingSettings;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Filesystem\FilesystemAdapter as Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Accepts written wishes, voice notes and videos with server-enforced quotas.
 *
 * Media flow (database and files stay consistent, ADR-033):
 *   1. reserve: short transaction locks the global storage row, the profile and the memory; checks the
 *      revision quota, the global quota (active bytes + in-flight reservations) and free disk; records the
 *      reservation on the memory row (one upload in flight per memory);
 *   2. validate outside any transaction (ffprobe, bounded slots) and move the file to a random private key;
 *   3. commit: second locked transaction re-checks everything, activates the new version, counts it;
 *   4. only then the replaced file is deleted. Any failure releases the reservation, deletes the new file and
 *      leaves the previous version and the quota untouched. Crashes are recovered by wedding:memories-cleanup.
 * Lock order everywhere: storage setting row → guest profile → memory.
 */
class MemoryStore
{
    public function __construct(private readonly MediaProbe $probe) {}

    /** @return array<string, mixed> */
    public static function state(GuestProfile $profile): array
    {
        $memories = Memory::with('activeVersion')->where('guest_profile_id', $profile->id)->get()->keyBy('kind');
        $max = (int) config('wedding.memories.max_successful_per_kind');
        $kinds = [];
        foreach (Memory::KINDS as $kind) {
            $memory = $memories[$kind] ?? null;
            $version = $memory?->activeVersion;
            $used = $memory->successful_count ?? 0;
            $kinds[$kind] = [
                'enabled' => self::isOpen($kind),
                'used' => $used,
                'remaining' => max(0, $max - $used),
                'active' => $version === null ? null : array_filter([
                    'version' => $version->version_no,
                    'submittedAt' => $version->created_at->toIso8601ZuluString(),
                    'text' => $version->body,
                    'mime' => $version->mime,
                    'bytes' => $kind === 'text' ? null : $version->bytes,
                    'durationMs' => $version->duration_ms,
                    'width' => $version->width,
                    'height' => $version->height,
                    // A native player cannot send X-Guest-Profile; the version binds playback to the displayed item.
                    'url' => $kind === 'text' ? null : "/api/v1/me/memories/{$kind}/media?v={$version->id}",
                ], fn ($value) => $value !== null),
                ...match ($kind) {
                    'text' => ['maxChars' => WeddingSettings::int('memories.text_max_chars')],
                    default => ['maxMs' => (int) config("wedding.memories.kinds.{$kind}.max_ms"), 'maxBytes' => (int) config("wedding.memories.kinds.{$kind}.max_bytes")],
                },
            ];
        }

        return ['enabled' => (bool) WeddingSettings::get('memories.enabled'), 'maxSubmissions' => $max, 'kinds' => $kinds];
    }

    public static function isOpen(string $kind): bool
    {
        return WeddingSettings::get('memories.enabled') && WeddingSettings::get("memories.{$kind}_enabled");
    }

    /** @return array<string, mixed> */
    public function submitText(GuestProfile $profile, BrowserSession $session, string $text, string $key, bool $public = false): array
    {
        DB::transaction(function () use ($profile, $session, $text, $key, $public) {
            $this->lockProfile($profile);
            $memory = $this->lockMemory($profile, 'text');
            if ($this->replay($memory, $key, $text)) {
                return;
            }

            $this->ensureOpen('text');
            $max = WeddingSettings::int('memories.text_max_chars');
            if (mb_strlen($text) > $max) {
                throw ValidationException::withMessages(['text' => "Ucapan maksimal {$max} karakter."]);
            }
            $this->ensureQuota($memory);
            $this->activate($memory, $session, ['body' => $text, 'bytes' => strlen($text)], $key);
            // Public only with consent on THIS submission; a revision without it makes the wish private again.
            $memory->forceFill(['public_at' => $public ? now() : null])->save();
        }, attempts: 3);

        return self::state($profile);
    }

    /** @return array<string, mixed> */
    public function submitMedia(GuestProfile $profile, BrowserSession $session, string $kind, UploadedFile $file, string $key): array
    {
        $size = (int) $file->getSize();
        $maxBytes = (int) config("wedding.memories.kinds.{$kind}.max_bytes");
        if ($size <= 0) {
            throw new ApiException(422, 'MEDIA_EMPTY', 'Rekaman kosong. Coba rekam ulang.');
        }
        if ($size > $maxBytes) {
            throw new ApiException(413, 'MEDIA_TOO_LARGE', 'Ukuran rekaman melebihi '.intdiv($maxBytes, 1000).' KB. Coba rekam ulang dengan durasi lebih pendek.');
        }
        $sha = (string) hash_file('sha256', (string) $file->getRealPath());
        $memory = $this->reserve($profile, $kind, $key, $size, $sha);
        if ($memory === null) {
            return self::state($profile);
        }

        $disk = Storage::disk(config('wedding.memories.disk'));
        $final = null;
        try {
            [$final, $meta] = $this->validateAndStore($file, $kind);
            [, $replaced] = DB::transaction(function () use ($profile, $session, $kind, $key, $final, $meta, $sha) {
                $limitBytes = $this->lockStorage();
                // Reserved with the upload size; a normalised voice note can be slightly larger, so re-check with
                // the stored size under the same storage lock (the global limit is never exceeded).
                if ((int) MemoryVersion::where('status', 'active')->whereNotNull('storage_key')->sum('bytes') + $meta['bytes'] > $limitBytes) {
                    throw new ApiException(507, 'STORAGE_FULL', 'Penyimpanan kenangan sudah penuh. Ucapan tulisan tetap bisa dikirim.');
                }
                $this->lockProfile($profile);
                // Blocked or closed while the file was being validated: refuse, nothing is counted.
                if (BrowserSession::whereKey($session->id)->value('blocked_at') !== null) {
                    throw new ApiException(403, 'SESSION_BLOCKED', 'Sesi ini dinonaktifkan oleh pengelola undangan.');
                }
                $this->ensureOpen($kind);
                $locked = $this->lockMemory($profile, $kind);
                if ($locked->pending_key !== $key) {
                    throw new ApiException(409, 'SUBMISSION_EXPIRED', 'Pengiriman terlalu lama dan dibatalkan. Coba kirim lagi.');
                }
                $this->ensureQuota($locked);

                return $this->activate($locked, $session, [
                    'storage_key' => $final, 'sha256' => $sha, ...$meta,
                ], $key);
            }, attempts: 3);
        } catch (Throwable $e) {
            if ($final !== null) {
                $disk->delete($final);
            }
            $this->release($memory, $key);
            throw $e;
        }

        // The swap is committed: now the replaced file can go (cleanup retries if this is interrupted).
        if ($replaced?->storage_key !== null) {
            $disk->delete($replaced->storage_key);
            $replaced->forceFill(['storage_key' => null])->save();
        }

        return self::state($profile);
    }

    private function ensureOpen(string $kind): void
    {
        if (! self::isOpen($kind)) {
            throw new ApiException(409, 'MEMORIES_CLOSED', 'Pengiriman kenangan jenis ini sedang ditutup oleh pengelola undangan.');
        }
    }

    /** The caller holds the memory lock. Read the committed receipt before checking limits for a new submission. */
    private function replay(Memory $memory, string $key, string $content): bool
    {
        if ($memory->successful_count === 0) {
            return false;
        }
        $existing = $memory->versions()->where('idempotency_key', $key)->lockForUpdate()->first();
        if ($existing === null) {
            return false;
        }
        $same = $memory->kind === 'text' ? hash_equals((string) $existing->body, $content) : hash_equals((string) $existing->sha256, $content);
        if (! $same) {
            throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key sudah dipakai untuk kiriman lain.');
        }

        return true;
    }

    /** Returns null if the exact submission was already committed. */
    private function reserve(GuestProfile $profile, string $kind, string $key, int $size, string $sha): ?Memory
    {
        return DB::transaction(function () use ($profile, $kind, $key, $size, $sha) {
            $limitBytes = $this->lockStorage();
            $this->lockProfile($profile);
            $memory = $this->lockMemory($profile, $kind);
            if ($this->replay($memory, $key, $sha)) {
                return null;
            }
            $this->ensureOpen($kind);
            $this->ensureQuota($memory);

            $stale = now()->subMinutes((int) config('wedding.memories.stale_minutes'));
            if ($memory->pending_key !== null && $memory->pending_since?->gt($stale)) {
                throw new ApiException(409, 'SUBMISSION_IN_PROGRESS', 'Kiriman sebelumnya masih diproses. Tunggu sebentar lalu coba lagi.', ['Retry-After' => '2']);
            }

            $active = (int) MemoryVersion::where('status', 'active')->whereNotNull('storage_key')->sum('bytes');
            $inFlight = (int) Memory::whereNotNull('pending_key')->where('pending_since', '>', $stale)->whereKeyNot($memory->id)->sum('pending_bytes');
            if ($active + $inFlight + $size > $limitBytes) {
                Log::warning('memories.storage_quota_reached', ['active' => $active, 'in_flight' => $inFlight, 'limit' => $limitBytes]);
                throw new ApiException(507, 'STORAGE_FULL', 'Penyimpanan kenangan sudah penuh. Ucapan tulisan tetap bisa dikirim.');
            }
            $free = @disk_free_space(Storage::disk(config('wedding.memories.disk'))->path(''));
            if ($free !== false && $free < $size + (int) config('wedding.memories.disk_free_margin_bytes')) {
                Log::error('memories.disk_almost_full', ['free' => $free]);
                throw new ApiException(507, 'STORAGE_FULL', 'Penyimpanan server hampir penuh. Coba lagi nanti; ucapan tulisan tetap bisa dikirim.');
            }

            $memory->forceFill(['pending_key' => $key, 'pending_bytes' => $size, 'pending_since' => now()])->save();

            return $memory;
        }, attempts: 3);
    }

    /**
     * @return array{string, array<string, mixed>} storage key and probed metadata
     */
    private function validateAndStore(UploadedFile $file, string $kind): array
    {
        $slot = $this->acquireSlot();
        $disk = Storage::disk(config('wedding.memories.disk'));
        $tmp = config('wedding.memories.tmp_dir').'/'.Str::random(40).'.part';
        try {
            // Our own random name; the client's file name and MIME type are ignored.
            $disk->makeDirectory(config('wedding.memories.tmp_dir'));
            if (! @copy((string) $file->getRealPath(), $disk->path($tmp))) {
                throw new ApiException(503, 'STORAGE_UNAVAILABLE', 'Penyimpanan sedang tidak tersedia. Coba lagi sebentar lagi.', ['Retry-After' => '5']);
            }
            $meta = $this->probe->inspect($disk->path($tmp), $kind);
            if ($kind === 'audio' && $meta['container'] !== 'mp4') {
                [$tmp, $meta] = $this->normaliseAudio($disk, $tmp, $meta);
            }
            $ext = (new MemoryVersion)->forceFill(['container' => $meta['container'], 'mime' => $meta['mime']])->extension();
            $final = config('wedding.memories.dir').'/'.$kind.'/'.now()->format('Y-m').'/'.bin2hex(random_bytes(16)).'.'.$ext;
            $disk->makeDirectory(dirname($final));
            if (! @rename($disk->path($tmp), $disk->path($final))) {
                throw new ApiException(503, 'STORAGE_UNAVAILABLE', 'Penyimpanan sedang tidak tersedia. Coba lagi sebentar lagi.', ['Retry-After' => '5']);
            }
            // Quota counts what is on disk (a normalised voice note differs from the upload). sha256 stays the
            // upload's fingerprint: lost-response retries of the same upload must still match it.
            $meta['bytes'] = (int) filesize($disk->path($final));

            return [$final, $meta];
        } finally {
            $disk->delete($tmp);
            $slot->release();
        }
    }

    /** At most N concurrent validations; extra uploads get a retryable 503 instead of queueing up CPU. */
    /**
     * Validated WebM/Ogg voice note → M4A (see MediaProbe::toM4a), re-validated. Any failure keeps the validated
     * original, so a guest's upload never fails because of this step.
     *
     * @param  array<string, mixed>  $meta
     * @return array{string, array<string, mixed>}
     */
    private function normaliseAudio(Filesystem $disk, string $tmp, array $meta): array
    {
        $m4a = $tmp.'.m4a';
        try {
            if ($this->probe->toM4a($disk->path($tmp), $disk->path($m4a))) {
                $converted = $this->probe->inspect($disk->path($m4a), 'audio');
                $disk->delete($tmp);

                return [$m4a, $converted];
            }
        } catch (ApiException) {
            // Re-validation refused the converted file: keep the original below.
        }
        $disk->delete($m4a);

        return [$tmp, $meta];
    }

    private function acquireSlot(): Lock
    {
        $seconds = (int) config('wedding.memories.ffprobe.timeout_seconds') * 3 + 10;
        for ($i = 0; $i < (int) config('wedding.memories.processing_slots'); $i++) {
            $lock = Cache::lock("memories-probe-slot-{$i}", $seconds);
            if ($lock->get()) {
                return $lock;
            }
        }
        throw new ApiException(503, 'MEDIA_BUSY', 'Server sedang memproses banyak rekaman. Coba lagi beberapa detik lagi.', ['Retry-After' => '3']);
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array{MemoryVersion, MemoryVersion|null} new active version and the one it replaced
     */
    private function activate(Memory $memory, BrowserSession $session, array $attributes, string $key): array
    {
        $replaced = $memory->active_version_id ? MemoryVersion::find($memory->active_version_id) : null;
        $replaced?->forceFill(['status' => 'replaced'])->save();

        $version = (new MemoryVersion)->forceFill([
            'memory_id' => $memory->id,
            'version_no' => $memory->successful_count + 1,
            'idempotency_key' => $key,
            'status' => 'active',
            'consent_at' => now(),
            ...$attributes,
        ]);
        $version->save();

        $memory->forceFill([
            'active_version_id' => $version->id,
            'successful_count' => $memory->successful_count + 1,
            'pending_key' => null, 'pending_bytes' => 0, 'pending_since' => null,
            'last_submitted_at' => now(),
            'read_at' => null, // new content is unread again
        ])->save();
        GuestProfile::whereKey($memory->guest_profile_id)->update(['last_seen_at' => now()]);

        Audit::record('guest.memory_submitted', $session, $memory, [
            'kind' => $memory->kind, 'version' => $version->version_no, 'bytes' => $version->bytes, 'duration_ms' => $version->duration_ms,
        ]);

        return [$version, $replaced];
    }

    private function ensureQuota(Memory $memory): void
    {
        if ($memory->successful_count >= (int) config('wedding.memories.max_successful_per_kind')) {
            throw new ApiException(409, 'MEMORY_QUOTA_EXHAUSTED', 'Kesempatan kirim untuk jenis kenangan ini sudah habis (kiriman pertama dan satu revisi).');
        }
    }

    private function release(Memory $memory, string $key): void
    {
        Memory::whereKey($memory->id)->where('pending_key', $key)->update(['pending_key' => null, 'pending_bytes' => 0, 'pending_since' => null]);
    }

    /** Global mutex for the storage quota; returns the configured limit in bytes. */
    private function lockStorage(): int
    {
        $row = WeddingSetting::where('key', 'memories.storage_limit_mb')->lockForUpdate()->first();
        if ($row === null) {
            WeddingSetting::firstOrCreate(['key' => 'memories.storage_limit_mb'], ['value' => WeddingSettings::DEFINITIONS['memories.storage_limit_mb']['default']]);
            WeddingSetting::where('key', 'memories.storage_limit_mb')->lockForUpdate()->first();
        }

        return WeddingSettings::int('memories.storage_limit_mb') * 1024 * 1024;
    }

    private function lockProfile(GuestProfile $profile): void
    {
        $locked = GuestProfile::whereKey($profile->id)->lockForUpdate()->firstOrFail();
        if ($locked->isBlocked()) {
            throw new ApiException(403, 'PROFILE_BLOCKED', 'Profil ini dinonaktifkan oleh pengelola undangan.');
        }
    }

    /** Caller holds the profile lock, so creating the row cannot race. */
    private function lockMemory(GuestProfile $profile, string $kind): Memory
    {
        $memory = Memory::where('guest_profile_id', $profile->id)->where('kind', $kind)->lockForUpdate()->first();
        if ($memory === null) {
            $memory = (new Memory)->forceFill(['guest_profile_id' => $profile->id, 'kind' => $kind]);
            $memory->save();
        }

        return $memory;
    }
}
