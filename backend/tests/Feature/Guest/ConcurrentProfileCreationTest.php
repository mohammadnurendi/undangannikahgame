<?php

namespace Tests\Feature\Guest;

use App\Guest\GuestSessions;
use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

/**
 * Proves the 3-profile quota under real parallelism: separate PHP processes, separate
 * MariaDB connections, committed data. RefreshDatabase transactions would hide races.
 */
class ConcurrentProfileCreationTest extends TestCase
{
    use DatabaseTruncation;

    protected $exceptTables = ['wedding_settings'];

    protected function setUp(): void
    {
        parent::setUp();
        // DatabaseTruncation only truncates before a test; also clean up after, so committed
        // rows never leak into later RefreshDatabase tests.
        $this->beforeApplicationDestroyed(fn () => $this->truncateTablesForAllConnections());
    }

    public function test_parallel_requests_never_exceed_the_profile_quota(): void
    {
        [$session] = app(GuestSessions::class)->start();
        $script = base_path('tests/Support/create-profile.php');
        $db = config('database.connections.mariadb');
        $env = ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mariadb', 'DB_DATABASE' => 'wedding_testing', 'DB_USERNAME' => $db['username'], 'DB_PASSWORD' => $db['password'], 'CACHE_STORE' => 'array', 'LOG_CHANNEL' => 'null'];

        $results = Process::concurrently(function (Pool $pool) use ($script, $session, $env) {
            foreach (range(1, 8) as $i) {
                $pool->env($env)->timeout(60)->command([PHP_BINARY, $script, $session->id, (string) $i]);
            }
        });

        $outputs = collect($results)->map(fn ($result) => trim($result->output()).trim($result->errorOutput()));
        $this->assertSame(3, $outputs->filter(fn ($o) => $o === 'created')->count(), $outputs->implode(' | '));
        $this->assertSame(5, $outputs->filter(fn ($o) => $o === 'PROFILE_LIMIT_REACHED')->count(), $outputs->implode(' | '));
        $this->assertSame(3, GuestProfile::where('browser_session_id', $session->id)->count());
        $this->assertSame(3, $session->refresh()->profiles_created);
    }
}
