<?php

namespace Tests;

use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Models\User;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Testing\TestResponse;
use PragmaRX\Google2FA\Google2FA;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /** Hard stop before any trait can migrate or truncate: tests may only ever touch wedding_testing. */
    public function createApplication(): Application
    {
        $app = parent::createApplication();
        $connection = $app['config']->get('database.connections.'.$app['config']->get('database.default'));
        // Three independent locks: environment, database name and a DB user that has no rights elsewhere.
        if ($app->environment() !== 'testing' || $connection['database'] !== 'wedding_testing' || $connection['username'] !== 'wedding_test') {
            throw new RuntimeException("Refusing to run tests: env [{$app->environment()}], database [{$connection['database']}], user [{$connection['username']}]; expected testing / wedding_testing / wedding_test.");
        }

        return $app;
    }

    protected function setUp(): void
    {
        parent::setUp();
        // Laravel's JSON test helpers drop cookies unless credentials are enabled; browsers send them same-origin.
        $this->withCredentials();
        // Backend tests must not depend on a frontend build being present.
        $this->withoutVite();
    }

    /** Signed-in admin with confirmed 2FA and a fresh session clock, as after a real login. */
    protected function actingAsAdmin(?User $user = null): User
    {
        $user ??= User::factory()->withTwoFactor()->create();
        $now = now()->getTimestamp();
        $this->actingAs($user)->withSession([
            'admin.auth_started_at' => $now,
            'admin.last_seen_at' => $now,
            'auth.password_confirmed_at' => $now,
        ]);

        return $user;
    }

    /** A real TOTP code for the user's encrypted secret, optionally for another moment. */
    protected function totp(User $user, ?int $timestamp = null): string
    {
        $google2fa = app(Google2FA::class);
        $secret = decrypt($user->two_factor_secret);

        return $google2fa->oathTotp($secret, intdiv($timestamp ?? time(), 30));
    }

    /**
     * Starts a guest session through the real endpoint.
     *
     * @return array{token: string, csrf: string, response: TestResponse}
     */
    protected function startGuestSession(): array
    {
        // A brand-new browser: no cookies or headers from a previous guest in the same test.
        $this->unencryptedCookies = [];
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $response = $this->postJson('/api/v1/session')->assertCreated();
        $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === config('wedding.guest.cookie'));

        return ['token' => $cookie->getValue(), 'csrf' => $response->json('data.csrfToken'), 'response' => $response];
    }

    /** JSON request as the given guest (cookie + CSRF header), like the game will send it. */
    protected function asGuest(array $guest): static
    {
        $this->flushHeaders();
        // One app instance serves every request in a test; drop the cached guard user like a new PHP request would.
        $this->app['auth']->forgetGuards();

        return $this->withUnencryptedCookie(config('wedding.guest.cookie'), $guest['token'])
            ->withHeader('X-CSRF-Token', $guest['csrf']);
    }

    /**
     * Inserts a guest directly (own browser session unless one is given), optionally with an RSVP.
     *
     * @param  array<string, mixed>  $profile  extra profile columns (e.g. blocked_at, created_at)
     * @param  array<string, mixed>  $session  extra session columns (e.g. is_demo, blocked_at)
     */
    protected function seedGuest(string $name, ?string $status = null, int $partySize = 1, array $profile = [], array $session = [], ?BrowserSession $in = null): GuestProfile
    {
        $in ??= BrowserSession::forceCreate(['token_hash' => hash('sha256', random_bytes(16)), 'last_seen_at' => now(), 'expires_at' => now()->addYear(), 'profiles_created' => 1, ...$session]);
        $guest = (new GuestProfile)->forceFill(['browser_session_id' => $in->id, 'display_name' => $name, 'avatar' => 'female', ...$profile]);
        $guest->save();
        if ($status !== null) {
            (new Rsvp)->forceFill([
                'guest_profile_id' => $guest->id, 'respondent_name' => $name, 'status' => $status,
                'party_size' => $status === 'not_attending' ? 0 : $partySize, 'last_updated_by' => 'guest',
            ])->save();
        }

        return $guest;
    }

    protected function createProfile(array $guest, string $name = 'Tamu Uji', string $avatar = 'female'): TestResponse
    {
        return $this->asGuest($guest)->postJson('/api/v1/profiles', ['displayName' => $name, 'avatar' => $avatar]);
    }
}
