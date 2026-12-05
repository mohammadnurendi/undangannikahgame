<?php

namespace Tests\Feature\Memory;

use App\Memory\MemoryStore;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryVersion;
use App\Models\WeddingSetting;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

/**
 * Real parallel uploads (separate PHP processes and MariaDB connections) against the revision quota and
 * the global storage quota. RefreshDatabase transactions would hide these races.
 */
class ConcurrentMemoryTest extends TestCase
{
    use DatabaseTruncation, MediaFixtures;

    protected $exceptTables = ['wedding_settings'];

    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->requiresFfmpeg();
        $this->root = storage_path('framework/testing/concurrent-disk-'.getmypid());
        File::ensureDirectoryExists($this->root);
        $this->beforeApplicationDestroyed(function () {
            File::deleteDirectory($this->root);
            WeddingSetting::where('key', 'memories.storage_limit_mb')->delete();
            $this->truncateTablesForAllConnections();
        });
    }

    /** @param  list<array{string, string}>  $jobs  [profile id, idempotency key] */
    private function parallel(array $jobs, string $fixture): array
    {
        $results = $this->submissionPool($jobs, $this->mediaFixture($fixture), 'audio')->start()->wait();

        return collect($results)->map(fn ($r) => trim($r->output()).trim($r->errorOutput()))->all();
    }

    /** @param  list<array{string, string}>  $jobs  [profile id, idempotency key] */
    private function submissionPool(array $jobs, string $payload, string $kind): Pool
    {
        $db = config('database.connections.mariadb');
        $env = ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mariadb', 'DB_DATABASE' => 'wedding_testing', 'DB_USERNAME' => $db['username'], 'DB_PASSWORD' => $db['password'], 'CACHE_STORE' => 'database', 'LOG_CHANNEL' => 'null'];

        return Process::pool(function (Pool $pool) use ($jobs, $kind, $payload, $env) {
            foreach ($jobs as [$profile, $key]) {
                $pool->env($env)->timeout(90)->command([PHP_BINARY, base_path('tests/Support/submit-memory.php'), $profile, $kind, $payload, $key, $this->root]);
            }
        });
    }

    public function test_parallel_text_retries_replay_one_committed_revision(): void
    {
        $profile = $this->seedGuest('Tamu Paralel');
        app(MemoryStore::class)->submitText($profile, $profile->browserSession, 'Versi pertama', 'ucapan-first-01');

        $job = [$profile->id, 'ucapan-retry-02'];
        // Both connections must reach the locking read before either can commit the revision.
        DB::beginTransaction();
        try {
            GuestProfile::whereKey($profile->id)->lockForUpdate()->firstOrFail();
            $running = $this->submissionPool([$job, $job], 'Revisi yang sama', 'text')->start();
            $deadline = microtime(true) + 15;
            do {
                $ready = count(File::glob($this->root.'/text-lock-*'));
                if ($ready === 2) {
                    break;
                }
                usleep(20_000);
            } while (microtime(true) < $deadline);
        } finally {
            DB::rollBack();
        }

        $outputs = collect($running->wait())->map(fn ($r) => trim($r->output()).trim($r->errorOutput()))->all();
        $this->assertSame(2, $ready, implode(' | ', $outputs));
        $this->assertSame(['ok', 'ok'], $outputs);
        $this->assertSame(2, MemoryVersion::count());
        $this->assertSame(2, Memory::firstOrFail()->successful_count);
    }

    public function test_parallel_uploads_for_one_profile_never_exceed_two_successful_versions(): void
    {
        $profile = $this->seedGuest('Tamu Paralel');
        $outputs = $this->parallel(array_map(fn ($i) => [$profile->id, "paralel-key-{$i}"], range(1, 6)), 'audio.webm');

        $ok = count(array_filter($outputs, fn ($o) => $o === 'ok'));
        $this->assertGreaterThanOrEqual(1, $ok, implode(' | ', $outputs));
        $this->assertLessThanOrEqual(2, $ok, implode(' | ', $outputs));
        foreach ($outputs as $output) {
            $this->assertContains($output, ['ok', 'SUBMISSION_IN_PROGRESS', 'MEMORY_QUOTA_EXHAUSTED', 'MEDIA_BUSY'], implode(' | ', $outputs));
        }
        $memory = Memory::firstOrFail();
        $this->assertSame($ok, MemoryVersion::count());
        $this->assertSame($ok, $memory->successful_count);
        $this->assertNull($memory->pending_key);
        $this->assertCount(1, File::allFiles($this->root.'/media'), 'only the active file remains');
    }

    public function test_parallel_uploads_of_many_profiles_respect_the_global_storage_limit(): void
    {
        // Room for exactly 3 copies of the fixture, with 8 guests uploading at once.
        $size = filesize($this->mediaFixture('audio.webm'));
        WeddingSetting::updateOrCreate(['key' => 'memories.storage_limit_mb'], ['value' => 100]);
        $filler = $this->seedGuest('Pengisi');
        $fillerMemory = Memory::forceCreate(['guest_profile_id' => $filler->id, 'kind' => 'video', 'active_version_id' => null]);
        MemoryVersion::forceCreate(['memory_id' => $fillerMemory->id, 'version_no' => 1, 'idempotency_key' => 'filler-key-01', 'storage_key' => 'media/video/filler.webm', 'bytes' => 100 * 1024 * 1024 - 3 * $size, 'status' => 'active', 'consent_at' => now()]);

        $profiles = array_map(fn ($i) => $this->seedGuest("Tamu {$i}")->id, range(1, 8));
        $outputs = $this->parallel(array_map(fn ($id) => [$id, 'global-key-01'], $profiles), 'audio.webm');

        $ok = count(array_filter($outputs, fn ($o) => $o === 'ok'));
        $this->assertLessThanOrEqual(3, $ok, implode(' | ', $outputs));
        $this->assertGreaterThanOrEqual(1, $ok, implode(' | ', $outputs));
        $this->assertSame(8 - $ok, count(array_filter($outputs, fn ($o) => in_array($o, ['STORAGE_FULL', 'MEDIA_BUSY'], true))), implode(' | ', $outputs));
        $this->assertLessThanOrEqual(100 * 1024 * 1024, (int) MemoryVersion::where('status', 'active')->sum('bytes'));
        $this->assertSame(0, Memory::whereNotNull('pending_key')->count());
    }
}
