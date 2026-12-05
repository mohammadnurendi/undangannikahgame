<?php

namespace Tests\Feature\Guest;

use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TurnstileTest extends TestCase
{
    use RefreshDatabase;

    private const BODY = ['displayName' => 'Tamu', 'avatar' => 'male'];

    protected function setUp(): void
    {
        parent::setUp();
        config(['wedding.turnstile.secret_key' => 'test-secret-not-real']);
    }

    public function test_missing_token_is_refused_when_turnstile_is_configured(): void
    {
        Http::fake();
        $guest = $this->startGuestSession();

        $this->createProfile($guest)->assertForbidden()->assertJsonPath('code', 'CHALLENGE_REQUIRED');
        Http::assertNothingSent();
    }

    public function test_valid_token_is_verified_server_side(): void
    {
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => true])]);
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'tok')->postJson('/api/v1/profiles', self::BODY)->assertCreated();

        Http::assertSent(fn ($request) => $request['secret'] === 'test-secret-not-real' && $request['response'] === 'tok');
    }

    public function test_retry_after_lost_response_replays_without_a_new_challenge_but_new_profiles_still_need_one(): void
    {
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => true])]);
        $guest = $this->startGuestSession();
        $first = $this->asGuest($guest)->withHeaders(['X-Turnstile-Token' => 'tok', 'Idempotency-Key' => 'profil-hilang-01'])->postJson('/api/v1/profiles', self::BODY)->assertCreated();

        // Turnstile tokens are single-use; the replay must not need (or spend) one.
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'profil-hilang-01')->postJson('/api/v1/profiles', self::BODY)
            ->assertCreated()->assertHeader('Idempotent-Replayed', 'true')->assertJsonPath('data.id', $first->json('data.id'));
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'profil-baru-002')->postJson('/api/v1/profiles', self::BODY)
            ->assertForbidden()->assertJsonPath('code', 'CHALLENGE_REQUIRED');

        Http::assertSentCount(1);
        $this->assertSame(1, GuestProfile::count());
    }

    public function test_rejected_token_is_refused(): void
    {
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => false, 'error-codes' => ['invalid-input-response']])]);
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'tok')->postJson('/api/v1/profiles', self::BODY)->assertForbidden()->assertJsonPath('code', 'CHALLENGE_FAILED');
    }

    public function test_spent_token_is_refused_and_a_fresh_token_succeeds_on_retry(): void
    {
        // Same shapes as Cloudflare's documented siteverify responses.
        Http::fake(['challenges.cloudflare.com/*' => Http::sequence()
            ->push(['success' => false, 'error-codes' => ['timeout-or-duplicate']])
            ->push(['success' => true, 'hostname' => 'example.com', 'error-codes' => []])]);
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'XXXX.DUMMY.TOKEN.XXXX')->postJson('/api/v1/profiles', self::BODY)
            ->assertForbidden()->assertJsonPath('code', 'CHALLENGE_FAILED');
        $this->assertSame(0, GuestProfile::count());
        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'fresh-token')->postJson('/api/v1/profiles', self::BODY)->assertCreated();
    }

    public function test_production_requires_the_token_to_be_issued_for_our_host(): void
    {
        Http::fake(['challenges.cloudflare.com/*' => Http::response(['success' => true, 'hostname' => 'evil.example', 'error-codes' => []])]);
        $guest = $this->startGuestSession();
        $this->app['env'] = 'production';
        config(['app.url' => 'https://undangan.example']);

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'tok')->postJson('/api/v1/profiles', self::BODY)->assertForbidden()->assertJsonPath('code', 'CHALLENGE_FAILED');
    }

    public function test_oversized_token_is_refused_without_calling_cloudflare(): void
    {
        Http::fake();
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', str_repeat('a', 2049))->postJson('/api/v1/profiles', self::BODY)->assertForbidden()->assertJsonPath('code', 'CHALLENGE_REQUIRED');
        Http::assertNothingSent();
    }

    public function test_verification_outage_fails_closed(): void
    {
        Http::fake(fn () => throw new ConnectionException('timeout'));
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('X-Turnstile-Token', 'tok')->postJson('/api/v1/profiles', self::BODY)->assertStatus(503)->assertJsonPath('code', 'CHALLENGE_UNAVAILABLE');
    }
}
