<?php

namespace Tests\Feature\Memory;

use App\Memory\MediaProbe;
use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryVersion;
use App\Models\RsvpHistory;
use App\Models\WeddingSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

class GuestMemoryApiTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
    }

    /** @return array<string, mixed> */
    private function guest(string $name = 'Tamu Kenangan'): array
    {
        $guest = $this->startGuestSession();
        $guest['profileId'] = $this->createProfile($guest, $name)->json('data.id');

        return $guest;
    }

    private function text(array $guest, string $text, string $key = 'ucapan-key-0001', bool $consent = true)
    {
        return $this->asGuest($guest)->withHeader('Idempotency-Key', $key)
            ->putJson('/api/v1/me/memories/text', ['text' => $text, 'consent' => $consent]);
    }

    private function upload(array $guest, string $kind, string $fixture, string $key = 'media-key-0001')
    {
        return $this->asGuest($guest)->withHeaders(['Idempotency-Key' => $key, 'Accept' => 'application/json'])
            ->post("/api/v1/me/memories/{$kind}", ['file' => $this->mediaUpload($fixture), 'consent' => '1']);
    }

    private function setting(string $key, mixed $value): void
    {
        WeddingSetting::updateOrCreate(['key' => $key], ['value' => $value]);
    }

    public function test_text_first_submission_revision_and_third_refused(): void
    {
        $guest = $this->guest();
        $this->asGuest($guest)->getJson('/api/v1/me/memories')->assertOk()
            ->assertJsonPath('data.kinds.text.remaining', 2)->assertJsonPath('data.kinds.text.maxChars', 500)
            ->assertJsonPath('data.kinds.audio.maxBytes', 500000)->assertJsonPath('data.kinds.video.maxBytes', 2000000)->assertJsonPath('data.kinds.video.maxMs', 5000);

        $this->text($guest, 'Selamat menempuh hidup baru!', 'ucapan-a-0001')->assertOk()
            ->assertJsonPath('data.kinds.text.active.text', 'Selamat menempuh hidup baru!')->assertJsonPath('data.kinds.text.remaining', 1);
        $this->text($guest, 'Revisi: semoga sakinah, mawaddah, warahmah.', 'ucapan-b-0002')->assertOk()
            ->assertJsonPath('data.kinds.text.active.version', 2)->assertJsonPath('data.kinds.text.remaining', 0);
        $this->text($guest, 'Ketiga', 'ucapan-c-0003')->assertStatus(409)->assertJsonPath('code', 'MEMORY_QUOTA_EXHAUSTED');

        $this->assertSame(['replaced', 'active'], MemoryVersion::orderBy('version_no')->pluck('status')->all());
        $this->assertSame(2, AuditLog::where('action', 'guest.memory_submitted')->count());
    }

    public function test_retry_with_same_key_is_replayed_without_using_quota_and_reused_key_with_other_text_is_refused(): void
    {
        $guest = $this->guest();
        foreach (range(1, 3) as $ignored) {
            $this->text($guest, 'Doa yang sama', 'ucapan-retry-01')->assertOk()->assertJsonPath('data.kinds.text.used', 1);
        }
        $this->text($guest, 'Isi lain', 'ucapan-retry-01')->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(1, MemoryVersion::count());
    }

    public function test_successful_text_retry_survives_closed_memories_and_a_lower_text_limit(): void
    {
        $guest = $this->guest();
        $message = str_repeat('a', 100);
        $this->text($guest, 'Kiriman pertama', 'ucapan-first-01')->assertOk();
        $this->text($guest, $message, 'ucapan-retry-02')->assertOk();

        $this->setting('memories.text_max_chars', 60);
        $this->text($guest, $message, 'ucapan-retry-02')->assertOk()
            ->assertJsonPath('data.kinds.text.remaining', 0)->assertJsonPath('data.kinds.text.maxChars', 60);

        $this->setting('memories.text_enabled', false);
        $this->text($guest, $message, 'ucapan-retry-02')->assertOk()
            ->assertJsonPath('data.kinds.text.active.text', $message)->assertJsonPath('data.kinds.text.enabled', false);
        $this->text($guest, 'Isi lain', 'ucapan-retry-02')->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(2, MemoryVersion::count());
        $this->assertSame(2, AuditLog::where('action', 'guest.memory_submitted')->count());
    }

    public function test_text_is_plain_text_limited_by_setting_and_needs_consent_and_a_key(): void
    {
        $guest = $this->guest();
        $this->setting('memories.text_max_chars', 60);

        $this->text($guest, str_repeat('a', 61))->assertStatus(422)->assertJsonPath('fieldErrors.text', 'Ucapan maksimal 60 karakter.');
        $this->text($guest, 'Halo', consent: false)->assertStatus(422)->assertJsonPath('fieldErrors.consent', 'Centang persetujuan penyimpanan terlebih dahulu.');
        $this->asGuest($guest)->putJson('/api/v1/me/memories/text', ['text' => 'Halo', 'consent' => true])->assertStatus(422)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REQUIRED');

        // Stored verbatim as text (rendered with textContent / React escaping); control characters removed.
        $payload = "<script>alert(1)</script>\u{202E}\r\nbaris dua\n\n\n\nakhir";
        $this->text($guest, $payload)->assertOk();
        $this->assertSame("<script>alert(1)</script>\nbaris dua\n\nakhir", MemoryVersion::firstOrFail()->body);
    }

    /** @return array<string, array{string, string}> */
    public static function validMedia(): array
    {
        return [
            'opus in webm' => ['audio', 'audio.webm'],
            'opus in ogg' => ['audio', 'audio.ogg'],
            'aac in mp4 (Safari)' => ['audio', 'audio.m4a'],
            'webm without duration header (MediaRecorder)' => ['audio', 'audio-nodur.webm'],
            'vp8 + opus in webm' => ['video', 'video.webm'],
            'h264 + aac in mp4 (Safari)' => ['video', 'video.mp4'],
        ];
    }

    #[DataProvider('validMedia')]
    public function test_valid_media_is_accepted_with_metadata_from_the_file_itself(string $kind, string $fixture): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();

        $this->upload($guest, $kind, $fixture)->assertOk()->assertJsonPath("data.kinds.{$kind}.used", 1);

        $version = MemoryVersion::firstOrFail();
        // Voice notes are stored as M4A/AAC whatever the browser recorded (plays on iPhone, Android and the dashboard).
        $ext = $kind === 'audio' ? 'm4a' : pathinfo($fixture, PATHINFO_EXTENSION);
        $this->assertMatchesRegularExpression("#^media/{$kind}/\\d{4}-\\d{2}/[0-9a-f]{32}\\.{$ext}$#", $version->storage_key, 'random internal name, real extension');
        $this->assertStringStartsWith("{$kind}/", $version->mime);
        $this->assertGreaterThan(2500, $version->duration_ms);
        $this->assertSame(hash_file('sha256', $this->mediaFixture($fixture)), $version->sha256, 'sha256 = upload fingerprint (idempotent retries)');
        $disk = Storage::disk(config('wedding.memories.disk'));
        $disk->assertExists($version->storage_key);
        $this->assertSame(filesize($disk->path($version->storage_key)), $version->bytes, 'quota counts the stored file');
        $kind === 'video' && $this->assertSame([640, 480], [$version->width, $version->height]);
        if ($kind === 'audio') {
            $this->assertSame(['audio/mp4', 'mp4', 'aac'], [$version->mime, $version->container, $version->codecs]);
            // The stored file really carries sound (the fixtures are sine tones), not just a valid container.
            exec('ffmpeg -hide_banner -nostats -i '.escapeshellarg($disk->path($version->storage_key)).' -af volumedetect -f null - 2>&1', $out);
            $this->assertMatchesRegularExpression('/max_volume: -(\d|[12]\d)(\.\d+)? dB/', implode("\n", $out), 'audible signal (peak above -30 dB)');
        }
    }

    /** @return array<string, array{string, string, int, string}> */
    public static function invalidMedia(): array
    {
        return [
            'voice note longer than 10 s' => ['audio', 'audio-long.webm', 422, 'MEDIA_INVALID'],
            'voice note just over 10 s' => ['audio', 'audio-over-limit.webm', 422, 'MEDIA_INVALID'],
            'voice note larger than 500 KB' => ['audio', 'audio-big-500k.webm', 413, 'MEDIA_TOO_LARGE'],
            'video just over 5 s' => ['video', 'video-over-limit.webm', 422, 'MEDIA_INVALID'],
            'video larger than 2 MB' => ['video', 'video-big-2m.webm', 413, 'PAYLOAD_TOO_LARGE|MEDIA_TOO_LARGE'],
            'video above 1280 px' => ['video', 'video-1080-with-audio.webm', 422, 'MEDIA_INVALID'],
            'video without audio' => ['video', 'video-small.webm', 422, 'MEDIA_INVALID'],
            'corrupted file' => ['video', 'corrupt.webm', 422, 'MEDIA_INVALID'],
            'php text renamed .webm' => ['audio', 'not-media.webm', 422, 'MEDIA_INVALID'],
            'png image renamed .webm' => ['video', 'image.webm', 422, 'MEDIA_INVALID'],
            'voice note sent as video' => ['video', 'audio.webm', 422, 'MEDIA_INVALID'],
            'video sent as voice note' => ['audio', 'video-small.webm', 422, 'MEDIA_INVALID'],
        ];
    }

    #[DataProvider('invalidMedia')]
    public function test_invalid_media_is_refused_without_using_quota_or_leaving_files(string $kind, string $fixture, int $status, string $codes): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();

        $response = $this->upload($guest, $kind, $fixture)->assertStatus($status);
        $this->assertContains($response->json('code'), explode('|', $codes));

        $this->assertSame(0, MemoryVersion::count());
        $this->assertSame(0, (int) Memory::sum('successful_count'));
        $this->assertNull(Memory::first()?->pending_key, 'reservation released');
        $this->assertSame([], Storage::disk(config('wedding.memories.disk'))->allFiles(), 'no temp or final file left');
    }

    public function test_empty_upload_is_refused(): void
    {
        $guest = $this->guest();
        $empty = tempnam(sys_get_temp_dir(), 'jbempty');
        $this->asGuest($guest)->withHeaders(['Idempotency-Key' => 'empty-key-01', 'Accept' => 'application/json'])
            ->post('/api/v1/me/memories/audio', ['file' => new UploadedFile($empty, 'a.webm', 'audio/webm', null, true), 'consent' => '1'])
            ->assertStatus(422);
        $this->assertSame(0, MemoryVersion::count());
    }

    public function test_media_revision_replaces_the_file_only_after_success_and_third_is_refused(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        $disk = Storage::disk(config('wedding.memories.disk'));

        $this->upload($guest, 'audio', 'audio.webm', 'vn-first-0001')->assertOk();
        $first = MemoryVersion::firstOrFail();

        // A failed replacement keeps the first recording and the quota.
        $this->upload($guest, 'audio', 'audio-long.webm', 'vn-bad-00002')->assertStatus(422);
        $disk->assertExists($first->storage_key);
        $this->asGuest($guest)->getJson('/api/v1/me/memories')->assertJsonPath('data.kinds.audio.remaining', 1)->assertJsonPath('data.kinds.audio.active.version', 1);

        $this->upload($guest, 'audio', 'audio.ogg', 'vn-second-003')->assertOk()->assertJsonPath('data.kinds.audio.active.version', 2);
        $disk->assertMissing($first->storage_key);
        $this->assertSame(['replaced', null], [$first->refresh()->status, $first->storage_key]);

        $this->upload($guest, 'audio', 'audio.m4a', 'vn-third-0004')->assertStatus(409)->assertJsonPath('code', 'MEMORY_QUOTA_EXHAUSTED');
        $this->assertCount(1, $disk->allFiles('media'));
    }

    public function test_lost_response_retry_with_same_key_replays_and_different_file_with_same_key_is_refused(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();

        $this->upload($guest, 'video', 'video.webm', 'vid-retry-001')->assertOk();
        $this->upload($guest, 'video', 'video.webm', 'vid-retry-001')->assertOk()->assertJsonPath('data.kinds.video.used', 1);
        $this->upload($guest, 'video', 'video.mp4', 'vid-retry-001')->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(1, MemoryVersion::count());
    }

    public function test_media_retry_replays_even_when_admin_closed_submissions(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        $this->upload($guest, 'audio', 'audio.webm', 'voice-retry-01')->assertOk();
        $this->setting('memories.enabled', false);

        $this->upload($guest, 'audio', 'audio.webm', 'voice-retry-01')->assertOk()
            ->assertJsonPath('data.kinds.audio.used', 1)->assertJsonPath('data.kinds.audio.enabled', false);
        $this->upload($guest, 'audio', 'audio.ogg', 'voice-new-0002')->assertStatus(409)->assertJsonPath('code', 'MEMORIES_CLOSED');
        $this->assertSame(1, MemoryVersion::count());
    }

    public function test_failed_database_activation_rolls_back_and_removes_only_the_new_file(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        $disk = Storage::disk(config('wedding.memories.disk'));
        $this->upload($guest, 'audio', 'audio.webm', 'voice-first-01')->assertOk();
        $first = MemoryVersion::firstOrFail();

        MemoryVersion::creating(function (MemoryVersion $version) use ($disk, $first) {
            $disk->assertExists($version->storage_key);
            $disk->assertExists($first->storage_key);
            // Make MariaDB reject activation after the new file has already moved into place.
            $version->version_no = $first->version_no;
        });

        $this->upload($guest, 'audio', 'audio.ogg', 'voice-revision-02')->assertStatus(500)->assertJsonPath('code', 'INTERNAL_ERROR');
        $this->assertSame(1, MemoryVersion::count());
        $this->assertSame('active', $first->refresh()->status);
        $memory = Memory::firstOrFail();
        $this->assertSame($first->id, $memory->active_version_id);
        $this->assertSame(1, $memory->successful_count);
        $this->assertNull($memory->pending_key);
        $this->assertSame(0, $memory->pending_bytes);
        $this->assertSame([$first->storage_key], $disk->allFiles());
    }

    public function test_upload_in_flight_blocks_a_parallel_one_and_stale_reservations_expire(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        Memory::forceCreate(['guest_profile_id' => $guest['profileId'], 'kind' => 'audio', 'pending_key' => 'other-upload-1', 'pending_bytes' => 5000, 'pending_since' => now()]);

        $this->upload($guest, 'audio', 'audio.webm')->assertStatus(409)->assertJsonPath('code', 'SUBMISSION_IN_PROGRESS')->assertHeader('Retry-After', '2');

        $this->travel(16)->minutes();
        $this->upload($guest, 'audio', 'audio.webm')->assertOk();
    }

    public function test_global_storage_limit_counts_active_files_and_uploads_in_flight(): void
    {
        $this->requiresFfmpeg();
        $this->setting('memories.storage_limit_mb', 100);
        // Another guest's upload in flight already holds almost the whole quota.
        $other = $this->seedGuest('Tamu Lain');
        Memory::forceCreate(['guest_profile_id' => $other->id, 'kind' => 'video', 'pending_key' => 'in-flight-0001', 'pending_bytes' => 100 * 1024 * 1024 - 10_000, 'pending_since' => now()]);
        $guest = $this->guest();

        $this->upload($guest, 'audio', 'audio.webm')->assertStatus(507)->assertJsonPath('code', 'STORAGE_FULL');
        $this->text($guest, 'Tulisan tetap bisa dikirim')->assertOk();
    }

    public function test_low_disk_headroom_refuses_media_without_consuming_quota(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        $disk = Storage::disk(config('wedding.memories.disk'));
        $free = disk_free_space($disk->path(''));
        $this->assertNotFalse($free);
        // Force the physical-disk guard without filling the machine's disk.
        config(['wedding.memories.disk_free_margin_bytes' => (int) $free + 1024 * 1024 * 1024]);

        $this->upload($guest, 'audio', 'audio.webm')->assertStatus(507)->assertJsonPath('code', 'STORAGE_FULL')
            ->assertJsonPath('message', 'Penyimpanan server hampir penuh. Coba lagi nanti; ucapan tulisan tetap bisa dikirim.');
        $this->assertSame(0, MemoryVersion::count());
        $this->assertSame(0, Memory::whereNotNull('pending_key')->count());
        $this->assertSame([], $disk->allFiles());
        $this->text($guest, 'Tulisan tetap bisa dikirim')->assertOk();
    }

    public function test_closed_memories_refuse_new_submissions_but_keep_existing_ones(): void
    {
        $guest = $this->guest();
        $this->text($guest, 'Sebelum ditutup')->assertOk();

        $this->setting('memories.text_enabled', false);
        $this->text($guest, 'Sesudah ditutup', 'ucapan-ditutup-2')->assertStatus(409)->assertJsonPath('code', 'MEMORIES_CLOSED');
        $this->setting('memories.text_enabled', true);
        $this->setting('memories.enabled', false);
        $this->text($guest, 'Sesudah ditutup', 'ucapan-ditutup-3')->assertStatus(409);

        $this->asGuest($guest)->getJson('/api/v1/me/memories')->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.kinds.text.active.text', 'Sebelum ditutup');
    }

    public function test_session_blocked_while_the_file_is_validated_is_refused_and_nothing_is_counted(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest();
        $real = app(MediaProbe::class);
        $this->app->instance(MediaProbe::class, new class($real) extends MediaProbe
        {
            public function __construct(private readonly MediaProbe $real) {}

            public function inspect(string $path, string $kind): array
            {
                BrowserSession::query()->update(['blocked_at' => now()]); // admin blocks mid-upload

                return $this->real->inspect($path, $kind);
            }
        });

        $this->upload($guest, 'audio', 'audio.webm')->assertForbidden()->assertJsonPath('code', 'SESSION_BLOCKED');
        $this->assertSame(0, MemoryVersion::count());
        $this->assertSame([], Storage::disk(config('wedding.memories.disk'))->allFiles());
        $this->assertNull(Memory::firstOrFail()->pending_key);
    }

    public function test_blocked_profile_cannot_submit_or_play(): void
    {
        $guest = $this->guest();
        $this->text($guest, 'Halo')->assertOk();
        GuestProfile::whereKey($guest['profileId'])->update(['blocked_at' => now()]);

        $this->text($guest, 'Lagi', 'ucapan-blokir-02')->assertForbidden();
        $this->asGuest($guest)->getJson('/api/v1/me/memories')->assertForbidden();
    }

    public function test_guest_plays_only_their_own_recording_with_range_support(): void
    {
        $this->requiresFfmpeg();
        $owner = $this->guest('Pemilik');
        $url = $this->upload($owner, 'audio', 'audio.webm')->assertOk()->json('data.kinds.audio.active.url');
        $stranger = $this->guest('Orang Lain');

        $this->asGuest($owner)->get($url)->assertOk()
            ->assertHeader('Content-Type', 'audio/mp4')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->asGuest($owner)->withHeader('Range', 'bytes=0-99')->get($url)
            ->assertStatus(206)->assertHeader('Content-Length', '100');
        $this->asGuest($owner)->get('/api/v1/me/memories/audio/media')->assertNotFound();
        $this->asGuest($stranger)->get($url)->assertNotFound();
        $this->asGuest($stranger)->withHeader('X-Guest-Profile', $owner['profileId'])->get($url)->assertStatus(409);
        $this->flushHeaders();
        $this->unencryptedCookies = [];
        $this->app['auth']->forgetGuards();
        $this->get($url)->assertUnauthorized();
    }

    public function test_native_player_in_an_old_tab_cannot_play_the_new_profiles_recording(): void
    {
        $this->requiresFfmpeg();
        $guest = $this->guest('Profil Pertama');
        $firstUrl = $this->upload($guest, 'audio', 'audio.webm')->assertOk()->json('data.kinds.audio.active.url');
        $this->createProfile($guest, 'Profil Kedua')->assertCreated();
        $secondUrl = $this->upload($guest, 'audio', 'audio.ogg')->assertOk()->json('data.kinds.audio.active.url');

        // Native media elements do not send the game's X-Guest-Profile header.
        $this->asGuest($guest)->get($firstUrl)->assertNotFound();
        $this->asGuest($guest)->get($secondUrl)->assertOk()->assertHeader('Content-Type', 'audio/mp4');
        $this->asGuest($guest)->postJson("/api/v1/profiles/{$guest['profileId']}/select")->assertOk();
        $this->asGuest($guest)->get($firstUrl)->assertOk()->assertHeader('Content-Type', 'audio/mp4');
        $this->asGuest($guest)->get($secondUrl)->assertNotFound();
    }

    public function test_writes_need_csrf_and_media_is_never_public(): void
    {
        $guest = $this->guest();
        $this->asGuest(['token' => $guest['token'], 'csrf' => str_repeat('0', 64)])->withHeader('Idempotency-Key', 'csrf-test-001')
            ->putJson('/api/v1/me/memories/text', ['text' => 'x', 'consent' => true])->assertStatus(419);

        $this->assertFalse(file_exists(public_path('storage')), 'no storage:link');
        $this->assertSame('local', config('wedding.memories.disk'));
        $this->assertStringContainsString('private', config('filesystems.disks.local.root'));
    }

    public function test_memories_never_touch_rsvp_or_progress(): void
    {
        $guest = $this->guest();
        $this->asGuest($guest)->putJson('/api/v1/me/rsvp', ['name' => 'X', 'status' => 'attending', 'partySize' => 2])->assertOk();
        $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => 'rsvp'])->assertOk();

        $this->text($guest, 'Doa')->assertOk();

        $this->assertSame(1, RsvpHistory::count());
        $this->assertSame(1, GuestProfile::findOrFail($guest['profileId'])->stations_visited);
    }
}
