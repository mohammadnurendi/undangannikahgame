<?php

namespace Tests\Feature\Guest;

use App\Models\GuestProfile;
use App\Support\EnvironmentGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use Tests\TestCase;
use Throwable;

/**
 * Real siteverify calls with Cloudflare's official testing secrets (no account needed). Skipped when offline.
 * developers.cloudflare.com/turnstile/troubleshooting/testing: test secrets accept only the dummy token.
 */
#[Group('network')]
class TurnstileLiveTest extends TestCase
{
    use RefreshDatabase;

    private const DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

    protected function setUp(): void
    {
        parent::setUp();
        try {
            Http::timeout(5)->asForm()->post(config('wedding.turnstile.verify_url'), ['secret' => 'x', 'response' => 'x']);
        } catch (Throwable) {
            $this->markTestSkipped('Cloudflare siteverify not reachable from this machine.');
        }
    }

    /** @return array<string, array{string, int, ?string}> */
    public static function secrets(): array
    {
        return [
            'always passes' => ['1x0000000000000000000000000000000AA', 201, null],
            'always fails' => ['2x0000000000000000000000000000000AA', 403, 'CHALLENGE_FAILED'],
            'token already spent' => ['3x0000000000000000000000000000000AA', 403, 'CHALLENGE_FAILED'],
        ];
    }

    #[DataProvider('secrets')]
    public function test_official_testing_secret(string $secret, int $status, ?string $code): void
    {
        config(['wedding.turnstile.secret_key' => $secret]);
        $guest = $this->startGuestSession();

        $response = $this->asGuest($guest)->withHeader('X-Turnstile-Token', self::DUMMY_TOKEN)
            ->postJson('/api/v1/profiles', ['displayName' => 'Tamu Turnstile', 'avatar' => 'female'])->assertStatus($status);
        if ($code !== null) {
            $response->assertJsonPath('code', $code);
        }
        $this->assertSame($status === 201 ? 1 : 0, GuestProfile::count());
    }

    /**
     * Observed 2026-12-05, contrary to the testing page ("test secrets accept only the dummy token"): the
     * always-pass testing secret accepted an arbitrary token. Testing keys therefore protect nothing, which is
     * why production refuses to boot with them (EnvironmentGuard, ADR-037). This test records the behaviour.
     */
    public function test_always_pass_testing_secret_accepts_any_token_so_it_must_never_reach_production(): void
    {
        config(['wedding.turnstile.secret_key' => '1x0000000000000000000000000000000AA']);
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'not-a-real-token')
            ->postJson('/api/v1/profiles', ['displayName' => 'Tamu Turnstile', 'avatar' => 'female'])->assertCreated();
        $this->assertContains('Turnstile testing keys are not allowed in production', EnvironmentGuard::problems([
            'app.key' => 'k', 'app.debug' => false, 'app.url' => 'https://x', 'session.secure' => true, 'session.http_only' => true, 'session.encrypt' => true,
            'hashing.driver' => 'argon2id', 'database.password' => 'p', 'wedding.turnstile.site_key' => '1x00000000000000000000AA',
            'wedding.turnstile.secret_key' => '1x0000000000000000000000000000000AA',
        ]));
    }
}
