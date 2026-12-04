<?php

namespace Tests\Feature\Guest;

use App\Models\BrowserSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GuestSessionTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_session_sets_an_httponly_lax_cookie_and_stores_only_a_hash(): void
    {
        ['token' => $token, 'response' => $response] = $this->startGuestSession();

        $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'jb_guest');
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('lax', $cookie->getSameSite());
        $this->assertFalse($cookie->isSecure(), 'local development runs on http');
        $this->assertSame('/', $cookie->getPath());

        $this->assertStringNotContainsString($token, $response->getContent(), 'raw token must never be in the body');
        $session = BrowserSession::sole();
        $this->assertSame(hash('sha256', $token), $session->token_hash);
        $this->assertNotSame($token, $session->token_hash);
        $response->assertJsonPath('data.resumed', false)->assertJsonPath('data.remainingProfiles', 3);
        $response->assertHeader('Cache-Control', 'no-store, private');
    }

    public function test_production_cookie_is_secure_with_host_prefix(): void
    {
        config(['wedding.guest.secure_cookie' => true, 'wedding.guest.cookie' => '__Host-jb_guest']);

        $response = $this->postJson('/api/v1/session')->assertCreated();
        $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === '__Host-jb_guest');

        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isSecure());
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertNull($cookie->getDomain());
    }

    public function test_refresh_resumes_the_same_session_without_creating_profiles(): void
    {
        $guest = $this->startGuestSession();
        $this->createProfile($guest)->assertCreated();

        $resumed = $this->asGuest($guest)->postJson('/api/v1/session')->assertOk();

        $resumed->assertJsonPath('data.resumed', true)
            ->assertJsonPath('data.csrfToken', $guest['csrf'])
            ->assertJsonCount(1, 'data.profiles')
            ->assertJsonPath('data.remainingProfiles', 2);
        $this->assertSame(1, BrowserSession::count());
    }

    public function test_unknown_or_malformed_cookie_starts_a_fresh_session(): void
    {
        $this->withUnencryptedCookie('jb_guest', str_repeat('x', 43))->postJson('/api/v1/session')->assertCreated();
        $this->withUnencryptedCookie('jb_guest', '<script>')->postJson('/api/v1/session')->assertCreated();

        $this->assertSame(2, BrowserSession::count());
    }

    public function test_expired_session_is_not_resumed(): void
    {
        $guest = $this->startGuestSession();
        BrowserSession::query()->update(['expires_at' => now()->subMinute()]);

        $this->asGuest($guest)->postJson('/api/v1/session')->assertCreated()->assertJsonPath('data.resumed', false);
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertUnauthorized()->assertJsonPath('code', 'GUEST_SESSION_REQUIRED');
    }

    public function test_blocked_session_is_refused(): void
    {
        $guest = $this->startGuestSession();
        BrowserSession::query()->update(['blocked_at' => now()]);

        $this->asGuest($guest)->postJson('/api/v1/session')->assertForbidden()->assertJsonPath('code', 'SESSION_BLOCKED');
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertForbidden();
    }

    public function test_last_seen_is_written_at_most_once_per_interval(): void
    {
        $guest = $this->startGuestSession();
        $first = BrowserSession::sole()->last_seen_at;

        $this->travel(5)->minutes();
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertOk();
        $this->assertTrue(BrowserSession::sole()->last_seen_at->equalTo($first));

        $this->travel(6)->minutes();
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertOk();
        $this->assertTrue(BrowserSession::sole()->last_seen_at->greaterThan($first));
    }
}
