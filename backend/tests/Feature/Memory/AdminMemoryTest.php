<?php

namespace Tests\Feature\Memory;

use App\Jobs\BuildMemoryExport;
use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryExport;
use App\Models\MemoryVersion;
use App\Models\User;
use App\Support\WeddingSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MediaFixtures;
use Tests\TestCase;
use ZipArchive;

class AdminMemoryTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
    }

    /** Stores an active memory directly (file copied onto the fake private disk). */
    private function seedMemory(GuestProfile $profile, string $kind, ?string $fixture = null, ?string $text = null, array $flags = []): Memory
    {
        $memory = Memory::forceCreate(['guest_profile_id' => $profile->id, 'kind' => $kind, 'successful_count' => 1, 'last_submitted_at' => now(), ...$flags]);
        $attributes = ['memory_id' => $memory->id, 'version_no' => 1, 'idempotency_key' => 'seed-'.$memory->id, 'status' => 'active', 'consent_at' => now(), 'body' => $text, 'bytes' => strlen((string) $text)];
        if ($fixture !== null) {
            $ext = pathinfo($fixture, PATHINFO_EXTENSION);
            $key = "media/{$kind}/2026-12/".bin2hex(random_bytes(16)).".{$ext}";
            Storage::disk(config('wedding.memories.disk'))->put($key, (string) file_get_contents($this->mediaFixture($fixture)));
            $container = $ext === 'm4a' ? 'mp4' : $ext;
            $attributes = [...$attributes, 'storage_key' => $key, 'mime' => "{$kind}/{$container}", 'container' => $container, 'bytes' => filesize($this->mediaFixture($fixture)), 'duration_ms' => 3000, 'sha256' => hash_file('sha256', $this->mediaFixture($fixture))];
        }
        $version = MemoryVersion::forceCreate($attributes);
        $memory->forceFill(['active_version_id' => $version->id])->save();

        return $memory;
    }

    private function names($response): array
    {
        return collect($response->viewData('page')['props']['memories']['data'])->pluck('displayName')->sort()->values()->all();
    }

    public function test_lists_carry_metadata_only_and_filter_by_read_favorite_status_and_name(): void
    {
        $this->actingAsAdmin();
        $this->seedMemory($this->seedGuest('Budi Santoso'), 'text', text: 'Selamat ya');
        $this->seedMemory($this->seedGuest('Siti Aminah'), 'text', text: 'Barakallah', flags: ['read_at' => now(), 'favorite_at' => now()]);
        $revised = $this->seedMemory($this->seedGuest('Dewi Revisi'), 'text', text: 'Revisi');
        MemoryVersion::where('memory_id', $revised->id)->update(['version_no' => 2]);

        $this->assertSame(['Budi Santoso', 'Dewi Revisi', 'Siti Aminah'], $this->names($this->get('/admin/memories/text')->assertOk()));
        $this->assertSame(['Budi Santoso', 'Dewi Revisi'], $this->names($this->get('/admin/memories/text?read=unread')));
        $this->assertSame(['Siti Aminah'], $this->names($this->get('/admin/memories/text?favorite=1')));
        $this->assertSame(['Dewi Revisi'], $this->names($this->get('/admin/memories/text?status=revised')));
        $this->assertSame(['Budi Santoso'], $this->names($this->get('/admin/memories/text?q=budi')));
        $this->get('/admin/memories/text?sort=random')->assertSessionHasErrors('sort');
        $this->get('/admin/memories/gift')->assertNotFound();

        $this->get('/admin/memories/text')->assertInertia(fn ($page) => $page->where('summary.text', 3)->where('summary.unread', 2)
            ->missing('memories.data.0.storageKey'));
    }

    public function test_admin_plays_with_range_and_downloads_with_a_friendly_name_audited(): void
    {
        $this->requiresFfmpeg();
        $this->actingAsAdmin();
        $memory = $this->seedMemory($this->seedGuest('Budi Santoso'), 'audio', 'audio.webm');

        $this->get("/admin/memories/item/{$memory->id}/media")->assertOk()->assertHeader('Content-Type', 'audio/webm')
            ->assertHeader('Cache-Control', 'no-store, private')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->withHeader('Range', 'bytes=10-19')->get("/admin/memories/item/{$memory->id}/media")->assertStatus(206)->assertHeader('Content-Length', '10');
        $this->assertSame(0, AuditLog::where('action', 'admin.memory_downloaded')->count(), 'playback is not a download');
        $this->flushHeaders();

        $download = $this->get("/admin/memories/item/{$memory->id}/media?download=1")->assertOk();
        $this->assertStringContainsString('attachment; filename=VN_Budi_Santoso_0001.webm', (string) $download->headers->get('Content-Disposition'));
        $this->assertSame(1, AuditLog::where('action', 'admin.memory_downloaded')->count());
    }

    public function test_guests_and_the_public_never_reach_admin_media_or_exports(): void
    {
        $this->requiresFfmpeg();
        $memory = $this->seedMemory($this->seedGuest('Rahasia'), 'video', 'video.webm');
        $export = MemoryExport::forceCreate(['user_id' => User::factory()->create()->id, 'kind' => 'video', 'scope' => [], 'status' => 'ready', 'storage_key' => 'memory-exports/x.zip', 'expires_at' => now()->addHour()]);

        foreach (["/admin/memories/item/{$memory->id}/media", '/admin/memories/video', "/admin/exports/memories/zip/{$export->id}"] as $url) {
            $this->get($url)->assertRedirect('/admin/login');
        }
        // A guest session cookie grants nothing on admin routes.
        $guest = $this->startGuestSession();
        $this->asGuest($guest)->get("/admin/memories/item/{$memory->id}/media")->assertRedirect('/admin/login');
        $this->post("/admin/memories/item/{$memory->id}/favorite", ['value' => true])->assertRedirect('/admin/login');
        $this->assertNull($memory->refresh()->favorite_at);
    }

    public function test_flags_and_bulk_mark_read(): void
    {
        $this->actingAsAdmin();
        $a = $this->seedMemory($this->seedGuest('A'), 'text', text: 'a');
        $b = $this->seedMemory($this->seedGuest('B'), 'text', text: 'b');

        $this->post("/admin/memories/item/{$a->id}/favorite", ['value' => true])->assertRedirect();
        $this->post("/admin/memories/item/{$a->id}/flagged", ['value' => true])->assertRedirect();
        $this->post("/admin/memories/item/{$a->id}/deleted", ['value' => true])->assertNotFound();
        $this->post('/admin/memories/read', ['ids' => [$a->id, $b->id]])->assertRedirect();
        $this->post('/admin/memories/read', ['ids' => ['../../etc/passwd']])->assertSessionHasErrors('ids.0');

        $this->assertNotNull($a->refresh()->favorite_at);
        $this->assertNotNull($a->flagged_at);
        $this->assertSame(2, Memory::whereNotNull('read_at')->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.memory_flagged')->count());
    }

    public function test_zip_of_all_matching_items_uses_store_mode_friendly_unique_names_and_a_manifest(): void
    {
        $this->requiresFfmpeg();
        $this->actingAsAdmin();
        $this->withSession(['auth.password_confirmed_at' => time()]);
        $this->seedMemory($this->seedGuest('Budi Santoso'), 'audio', 'audio.webm');
        $this->seedMemory($this->seedGuest('Budi Santoso'), 'audio', 'audio.ogg');
        $this->seedMemory($this->seedGuest('=HYPERLINK("x")'), 'audio', 'audio.m4a');
        $this->seedMemory($this->seedGuest('Dibaca'), 'audio', 'audio.webm', flags: ['read_at' => now()]);

        $this->post('/admin/exports/memories/audio?read=unread')->assertRedirect(); // queue is sync in tests
        $export = MemoryExport::firstOrFail();
        $this->assertSame('ready', $export->status);
        $this->assertSame(3, $export->file_count);

        $zip = new ZipArchive;
        $zip->open(Storage::disk(config('wedding.memories.disk'))->path($export->storage_key));
        $names = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $stat = $zip->statIndex($i);
            $names[] = $stat['name'];
            $stat['name'] !== 'manifest.csv' && $this->assertSame(ZipArchive::CM_STORE, $stat['comp_method']);
        }
        // Sanitized ASCII names, unique numbers, extension from the real container (webm/ogg/m4a).
        $media = array_values(array_filter($names, fn ($n) => $n !== 'manifest.csv'));
        $this->assertCount(4, $names);
        $this->assertContains('manifest.csv', $names);
        foreach ($media as $name) {
            $this->assertMatchesRegularExpression('/^VN_(Budi_Santoso|HYPERLINK_x)_000[1-3]\.(webm|ogg|m4a)$/', $name);
        }
        $this->assertSame(['0001', '0002', '0003'], collect($media)->map(fn ($n) => (string) preg_replace('/^.*_(\d{4})\..*$/', '$1', $n))->sort()->values()->all());
        $this->assertSame(['m4a', 'ogg', 'webm'], collect($media)->map(fn ($n) => pathinfo($n, PATHINFO_EXTENSION))->sort()->values()->all());
        $manifest = (string) $zip->getFromName('manifest.csv');
        $this->assertStringContainsString("'=HYPERLINK", $manifest, 'formula injection neutralised');
        $this->assertStringNotContainsString('Dibaca', $manifest, 'filters respected');
        $zip->close();

        $download = $this->get("/admin/exports/memories/zip/{$export->id}")->assertOk()->assertHeader('Content-Type', 'application/zip');
        $this->assertStringContainsString('jalan-berdua_voice-note_', (string) $download->headers->get('Content-Disposition'));
        $this->assertSame(1, AuditLog::where('action', 'admin.memory_export_downloaded')->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.memory_export_requested')->count());
    }

    public function test_zip_of_selected_items_needs_recent_password_and_respects_limits(): void
    {
        $this->requiresFfmpeg();
        $user = $this->actingAsAdmin();
        $one = $this->seedMemory($this->seedGuest('Satu'), 'video', 'video.webm');
        $this->seedMemory($this->seedGuest('Dua'), 'video', 'video.mp4');

        $this->actingAs($user)->withSession(['admin.auth_started_at' => time(), 'admin.last_seen_at' => time(), 'auth.password_confirmed_at' => time() - 3600]);
        $this->post('/admin/exports/memories/video', ['ids' => [$one->id]])->assertRedirect('/admin/user/confirm-password');
        $this->assertSame(0, MemoryExport::count());

        $this->withSession(['auth.password_confirmed_at' => time()]);
        $this->post('/admin/exports/memories/video', ['ids' => [$one->id]])->assertRedirect();
        $this->assertSame(1, MemoryExport::firstOrFail()->file_count);

        MemoryExport::query()->update(['status' => 'running']);
        MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'video', 'scope' => [], 'status' => 'queued']);
        $this->post('/admin/exports/memories/video')->assertSessionHasErrors('export');
    }

    public function test_zip_across_all_kinds_includes_written_wishes_media_and_missing_file_status(): void
    {
        $this->requiresFfmpeg();
        $this->actingAsAdmin();
        $disk = Storage::disk(config('wedding.memories.disk'));
        $profile = $this->seedGuest('Tamu Lengkap');
        $this->seedMemory($profile, 'text', text: 'Doa untuk pengantin');
        $this->seedMemory($profile, 'audio', 'audio.webm');
        $missing = $this->seedMemory($profile, 'video', 'video.webm');
        $disk->delete($missing->activeVersion->storage_key);
        $this->seedMemory($this->seedGuest('Tamu Lain'), 'text', text: 'Doa lain');

        $this->post('/admin/exports/memories/all', ['q' => 'Tamu Lengkap'])->assertRedirect()->assertSessionHasNoErrors();
        $export = MemoryExport::firstOrFail();
        $this->assertSame('ready', $export->status);
        $this->assertSame(2, $export->file_count);
        $this->assertStringContainsString('1 berkas', $export->error);

        $zip = new ZipArchive;
        $this->assertTrue($zip->open($disk->path($export->storage_key)));
        $this->assertSame(3, $zip->numFiles);
        $manifest = (string) $zip->getFromName('manifest.csv');
        $this->assertStringContainsString($missing->id, $manifest);
        $this->assertStringContainsString('berkas hilang', $manifest);
        $this->assertStringNotContainsString('Tamu Lain', $manifest);
        $this->assertStringContainsString('Doa untuk pengantin', (string) $zip->getFromName('ucapan.csv'));
        $zip->close();
        $this->get('/admin/memories/video')->assertInertia(fn ($page) => $page->where('exports.0.kind', 'all'));
        $this->get('/admin/memories/all')->assertNotFound();
    }

    public function test_expired_or_failed_zip_cannot_be_downloaded(): void
    {
        $user = $this->actingAsAdmin();
        $this->withSession(['auth.password_confirmed_at' => time()]);
        Storage::disk(config('wedding.memories.disk'))->put('memory-exports/old.zip', 'x');
        $expired = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'audio', 'scope' => [], 'status' => 'ready', 'storage_key' => 'memory-exports/old.zip', 'expires_at' => now()->subMinute()]);
        $failed = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'audio', 'scope' => [], 'status' => 'failed']);

        $this->get("/admin/exports/memories/zip/{$expired->id}")->assertNotFound();
        $this->get("/admin/exports/memories/zip/{$failed->id}")->assertNotFound();
    }

    public function test_text_csv_export_is_formula_safe_and_audited(): void
    {
        $this->actingAsAdmin();
        $this->withSession(['auth.password_confirmed_at' => time()]);
        $this->seedMemory($this->seedGuest('Penulis'), 'text', text: '=cmd|"/c calc"!A1');

        $csv = $this->get('/admin/exports/memories-text')->assertOk()->streamedContent();
        $this->assertStringContainsString("'=cmd", $csv);
        $this->assertSame(1, AuditLog::where('action', 'admin.export')->where('metadata->type', 'memories_text')->count());
    }

    public function test_cleanup_recovers_interrupted_work_but_never_touches_active_or_fresh_files(): void
    {
        $this->requiresFfmpeg();
        $disk = Storage::disk(config('wedding.memories.disk'));
        $active = $this->seedMemory($this->seedGuest('Aktif'), 'audio', 'audio.webm');
        $activeKey = $active->activeVersion->storage_key;
        $replacedKey = 'media/audio/2026-12/'.str_repeat('a', 32).'.webm';
        $disk->put($replacedKey, 'old');
        MemoryVersion::forceCreate(['memory_id' => $active->id, 'version_no' => 2, 'idempotency_key' => 'old-version-1', 'status' => 'replaced', 'storage_key' => $replacedKey, 'consent_at' => now()]);
        $disk->put('media/audio/2026-12/orphan.webm', 'orphan');
        $disk->put('media-tmp/abandoned.part', 'tmp');
        $stuck = Memory::forceCreate(['guest_profile_id' => $this->seedGuest('Macet')->id, 'kind' => 'video', 'pending_key' => 'stuck-upload-1', 'pending_bytes' => 9000, 'pending_since' => now()->subMinutes(20)]);
        // File ages come from the filesystem, so age the abandoned ones for real.
        foreach (['media/audio/2026-12/orphan.webm', 'media-tmp/abandoned.part'] as $old) {
            touch($disk->path($old), time() - 3600);
        }
        $disk->put('media-tmp/fresh.part', 'uploading now');
        $disk->put('media/video/2026-12/just-moved.webm', 'commit in progress');
        Artisan::call('wedding:memories-cleanup');

        $disk->assertExists($activeKey);
        $disk->assertExists(['media-tmp/fresh.part', 'media/video/2026-12/just-moved.webm']);
        $disk->assertMissing([$replacedKey, 'media/audio/2026-12/orphan.webm', 'media-tmp/abandoned.part']);
        $this->assertNull($stuck->refresh()->pending_key);
    }

    public function test_cleanup_removes_a_zip_renamed_before_its_status_committed(): void
    {
        $user = User::factory()->create();
        $export = MemoryExport::forceCreate([
            'user_id' => $user->id, 'kind' => 'video', 'scope' => [], 'status' => 'running', 'started_at' => now()->subHours(3),
        ]);
        $disk = Storage::disk(config('wedding.memories.disk'));
        $disk->put($export->archiveKey(), 'unpublished archive');
        $disk->put($export->archiveKey().'.manifest.part', 'scratch');

        $this->assertSame(0, Artisan::call('wedding:memories-cleanup'));

        $this->assertSame('failed', $export->refresh()->status);
        $disk->assertMissing([$export->archiveKey(), $export->archiveKey().'.manifest.part']);
    }

    public function test_cleanup_sees_every_orphan_in_a_large_directory(): void
    {
        // SPL iterators listed only part of a large directory on the Docker Desktop bind mount; readdir() lists all.
        $disk = Storage::disk(config('wedding.memories.disk'));
        foreach (range(1, 200) as $i) {
            $disk->put("media/audio/2026-11/orphan-{$i}.webm", 'x');
            touch($disk->path("media/audio/2026-11/orphan-{$i}.webm"), time() - 3600);
        }

        Artisan::call('wedding:memories-cleanup');

        $this->assertSame([], glob($disk->path('media/audio/2026-11').'/*'));
    }

    public function test_delete_on_request_removes_files_and_rows_but_not_rsvp_or_profile(): void
    {
        $this->requiresFfmpeg();
        $profile = $this->seedGuest('Minta Hapus', 'attending', 2);
        $audio = $this->seedMemory($profile, 'audio', 'audio.webm');
        $this->seedMemory($profile, 'text', text: 'hapus saya');
        $key = $audio->activeVersion->storage_key;

        $this->assertSame(0, Artisan::call('wedding:memories-delete', ['profile' => $profile->id, '--force' => true]));

        Storage::disk(config('wedding.memories.disk'))->assertMissing($key);
        $this->assertSame(0, Memory::count() + MemoryVersion::count());
        $this->assertNotNull(GuestProfile::find($profile->id)?->rsvp);
        $this->assertSame(1, AuditLog::where('action', 'system.memories_deleted')->count());
    }

    public function test_deletion_cancels_any_zip_that_might_contain_the_deleted_memory(): void
    {
        $user = $this->actingAsAdmin();
        $profile = $this->seedGuest('Minta Hapus');
        $this->seedMemory($profile, 'text', text: 'Privat');
        $disk = Storage::disk(config('wedding.memories.disk'));
        $all = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'all', 'scope' => [], 'status' => 'ready', 'expires_at' => now()->addHour()]);
        $all->forceFill(['storage_key' => $all->archiveKey()])->save();
        $disk->put($all->archiveKey(), 'ZIP with private text');
        $queued = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'text', 'scope' => [], 'status' => 'queued']);
        $unrelated = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => 'video', 'scope' => [], 'status' => 'queued']);

        $this->assertSame(0, Artisan::call('wedding:memories-delete', ['profile' => $profile->id, '--kind' => 'text', '--force' => true]));

        $this->assertSame('failed', $all->refresh()->status);
        $this->assertNull($all->storage_key);
        $disk->assertMissing($all->archiveKey());
        $this->get("/admin/exports/memories/zip/{$all->id}")->assertNotFound();
        (new BuildMemoryExport($queued->id))->handle();
        $this->assertSame('failed', $queued->refresh()->status);
        $disk->assertMissing($queued->archiveKey());
        $this->assertSame('queued', $unrelated->refresh()->status);
    }

    public function test_overview_detail_and_settings_show_real_memory_data(): void
    {
        $this->requiresFfmpeg();
        $this->actingAsAdmin();
        $profile = $this->seedGuest('Lengkap');
        $this->seedMemory($profile, 'text', text: 'Doa');
        $this->seedMemory($profile, 'video', 'video.webm', flags: ['read_at' => now()]);

        $this->get('/admin')->assertInertia(fn ($page) => $page->where('metrics.memories.text', 1)->where('metrics.memories.video', 1)
            ->where('metrics.memories.unread', 1)->where('metrics.memories.storageLimitBytes', 5120 * 1024 * 1024)
            ->where('metrics.memories.storageBytes', filesize($this->mediaFixture('video.webm'))));
        $this->get("/admin/guests/{$profile->id}")->assertInertia(fn ($page) => $page->where('memories.text.active.text', 'Doa')
            ->where('memories.video.remaining', 1)->where('memories.audio.active', null));

        $settings = ['guest' => ['max_profiles' => 3], 'rsvp' => ['max_party_size' => 5, 'enabled' => true], 'event' => ['expected_guests' => 2000],
            'memories' => ['enabled' => true, 'text_enabled' => true, 'audio_enabled' => false, 'video_enabled' => true, 'text_max_chars' => 5000, 'storage_limit_mb' => 999999],
            'gifts' => ['enabled' => true, 'gateway_enabled' => true, 'manual_enabled' => true]];
        $this->put('/admin/wedding-settings', $settings)->assertSessionHasErrors(['memories.text_max_chars', 'memories.storage_limit_mb']);
        $settings['memories'] = [...$settings['memories'], 'text_max_chars' => 300, 'storage_limit_mb' => 2048];
        $this->put('/admin/wedding-settings', $settings)->assertSessionHasNoErrors();
        $this->assertFalse((bool) WeddingSettings::get('memories.audio_enabled'));
        $this->assertSame(1, Memory::where('kind', 'video')->count(), 'closing a kind never deletes memories');
    }
}
