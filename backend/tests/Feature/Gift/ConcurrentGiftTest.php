<?php

namespace Tests\Feature\Gift;

use App\Actions\Guest\CreateGuestProfile;
use App\Gift\GiftLedger;
use App\Gift\MockProvider;
use App\Guest\GuestSessions;
use App\Models\Gift;
use App\Models\GiftEvent;
use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Process\Pool;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

/**
 * Gift races under real parallelism: separate PHP processes and MariaDB connections with committed data.
 * The mock provider's state lives in the database cache so every process sees the same "provider".
 */
class ConcurrentGiftTest extends TestCase
{
    use DatabaseTruncation;

    protected $exceptTables = ['wedding_settings'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->beforeApplicationDestroyed(fn () => $this->truncateTablesForAllConnections());
        config(['wedding.gifts.provider' => 'mock', 'cache.default' => 'database']);
    }

    private function profile(): GuestProfile
    {
        [$session] = app(GuestSessions::class)->start();

        return app(CreateGuestProfile::class)->handle($session, 'Tamu Paralel', 'female');
    }

    /** @return Collection<int, string> */
    private function parallel(array $args, int $times = 6): Collection
    {
        $db = config('database.connections.mariadb');
        $env = ['APP_ENV' => 'testing', 'DB_CONNECTION' => 'mariadb', 'DB_DATABASE' => 'wedding_testing', 'DB_USERNAME' => $db['username'],
            'DB_PASSWORD' => $db['password'], 'CACHE_STORE' => 'database', 'LOG_CHANNEL' => 'null'];
        $script = base_path('tests/Support/gift-parallel.php');
        $results = Process::concurrently(function (Pool $pool) use ($env, $script, $args, $times) {
            foreach (range(1, $times) as $ignored) {
                $pool->env($env)->timeout(60)->command([PHP_BINARY, $script, ...$args]);
            }
        });

        return collect($results)->map(fn ($r) => trim($r->output()).trim($r->errorOutput()));
    }

    public function test_the_same_notification_delivered_in_parallel_changes_status_once(): void
    {
        $profile = $this->profile();
        $gift = app(GiftLedger::class)->createGateway($profile, $profile->browserSession, 100_000, false, 'parallel-notify-01');
        $notification = app(MockProvider::class)->simulate((string) $gift->provider_order_id, 'paid');

        $outputs = $this->parallel(['notify', $gift->id, $notification['body']]);

        $this->assertSame(['paid'], $outputs->unique()->values()->all(), $outputs->implode(' | '));
        $this->assertSame('paid', $gift->refresh()->status);
        $this->assertSame(['created', 'provider_status'], GiftEvent::orderBy('id')->pluck('type')->all());
    }

    public function test_parallel_checkouts_with_one_idempotency_key_create_one_gift(): void
    {
        $profile = $this->profile();

        $outputs = $this->parallel(['checkout', $profile->id, 'parallel-checkout-1']);

        $gift = Gift::sole();
        // Every process either got the same gift or was told the identical request is still in progress.
        $this->assertSame([], $outputs->reject(fn ($o) => $o === $gift->id || $o === 'IDEMPOTENCY_IN_PROGRESS')->values()->all(), $outputs->implode(' | '));
        $this->assertGreaterThanOrEqual(1, $outputs->filter(fn ($o) => $o === $gift->id)->count());
        $this->assertSame(1, GiftEvent::where('type', 'created')->count());
    }
}
