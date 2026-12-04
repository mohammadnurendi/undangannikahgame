<?php

namespace Tests\Feature\Guest;

use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

/**
 * Double taps, retries after a lost response and several tabs hit the same profile at once.
 * Separate PHP processes and MariaDB connections prove the row lock keeps progress consistent.
 */
class ConcurrentProgressTest extends TestCase
{
    use DatabaseTruncation;

    protected $exceptTables = ['wedding_settings'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->beforeApplicationDestroyed(fn () => $this->truncateTablesForAllConnections());
    }

    /** @return list<string> */
    private function parallel(GuestProfile $profile, string $action, int $times = 8): array
    {
        $db = config('database.connections.mariadb');
        $env = ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mariadb', 'DB_DATABASE' => 'wedding_testing', 'DB_USERNAME' => $db['username'], 'DB_PASSWORD' => $db['password'], 'CACHE_STORE' => 'array', 'LOG_CHANNEL' => 'null'];
        $results = Process::concurrently(function (Pool $pool) use ($profile, $action, $times, $env) {
            foreach (range(1, $times) as $ignored) {
                $pool->env($env)->timeout(60)->command([PHP_BINARY, base_path('tests/Support/game-progress.php'), $profile->id, $action]);
            }
        });

        return collect($results)->map(fn ($r) => trim($r->output()).trim($r->errorOutput()))->all();
    }

    public function test_parallel_visits_of_the_same_station_are_recorded_once(): void
    {
        $profile = $this->seedGuest('Tamu Paralel', 'attending', 2);

        $outputs = $this->parallel($profile, 'rsvp');

        $this->assertSame(array_fill(0, 8, '1:1'), $outputs, implode(' | ', $outputs));
        $this->assertSame(1, DB::table('station_visits')->count());
        $this->assertSame(1, $profile->refresh()->stations_visited);
    }

    public function test_parallel_replays_start_exactly_one_new_run(): void
    {
        $profile = $this->seedGuest('Tamu Paralel', 'attending', 2, ['stations_visited' => 3]);

        $outputs = $this->parallel($profile, 'replay');

        $this->assertSame(array_fill(0, 8, '2:0'), $outputs, implode(' | ', $outputs));
        $this->assertSame(2, $profile->refresh()->game_run);
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'guest.game_replayed')->count());
    }
}
