<?php

namespace Tests\Feature\Admin;

use App\Http\Controllers\Auth\DevLoginController;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\EnvironmentGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.google' => ['client_id' => 'test-client.apps.googleusercontent.com', 'client_secret' => 'test-secret-not-real', 'redirect' => 'http://localhost:8000/admin/auth/google/callback']]);
    }

    private function admin(string $email = 'rifqi@example.test', array $attributes = []): User
    {
        return User::factory()->create(['email' => $email, 'password' => null, 'two_factor_secret' => null, 'two_factor_confirmed_at' => null, ...$attributes]);
    }

    private function googleReturns(string $sub, string $email, bool $verified = true): void
    {
        Socialite::fake('google', SocialiteUser::fake(['id' => $sub, 'email' => $email, 'email_verified' => $verified, 'token' => 'ya29.fake-access-token', 'refreshToken' => '1//fake-refresh-token']));
    }

    private function returnFromGoogle()
    {
        $this->withSession(['admin.google_intent' => 'login']);

        return $this->get('/admin/auth/google/callback?code=fake&state=fake');
    }

    public function test_redirect_asks_google_only_for_basic_identity_with_state(): void
    {
        $response = $this->get('/admin/auth/google/redirect')->assertRedirect();
        $url = $response->headers->get('Location');

        $this->assertStringStartsWith('https://accounts.google.com/o/oauth2/auth?', $url);
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        $this->assertSame(['openid', 'profile', 'email'], explode(' ', $query['scope']));
        $this->assertSame('select_account', $query['prompt']);
        $this->assertSame('code', $query['response_type']);
        $this->assertArrayNotHasKey('access_type', $query, 'no offline access: refresh tokens are never requested');
        $this->assertSame(session('state'), $query['state']);
        $this->assertSame(40, strlen($query['state']));
    }

    public function test_google_login_is_hidden_when_not_configured(): void
    {
        config(['services.google.client_id' => null]);

        $this->get('/admin/auth/google/redirect')->assertNotFound();
        $this->get('/admin/login')->assertInertia(fn ($page) => $page->where('googleEnabled', false));
    }

    public function test_first_login_of_a_whitelisted_admin_links_the_google_sub_without_totp(): void
    {
        $admin = $this->admin();
        $this->googleReturns('google-sub-1', 'Rifqi@Example.test');
        $this->get('/admin/login');
        $before = session()->getId();

        $this->returnFromGoogle()->assertRedirect('/admin');

        $this->assertAuthenticatedAs($admin);
        $this->assertNotSame($before, session()->getId(), 'session id regenerated');
        $this->assertSame('google', session('admin.auth_method'));
        $admin->refresh();
        $this->assertSame('google-sub-1', $admin->google_sub);
        $this->assertNotNull($admin->google_linked_at);
        $this->assertSame(1, AuditLog::where('action', 'admin.google_linked')->count());
        $this->assertSame(['method' => 'google'], AuditLog::where('action', 'admin.login')->sole()->metadata);
        $this->get('/admin')->assertOk();
    }

    public function test_later_logins_match_the_sub_even_if_the_google_email_changed(): void
    {
        $admin = $this->admin(attributes: ['google_sub' => 'google-sub-1', 'google_email' => 'rifqi@example.test']);
        $this->googleReturns('google-sub-1', 'rifqi.baru@gmail.com');

        $this->returnFromGoogle()->assertRedirect('/admin');

        $this->assertAuthenticatedAs($admin);
        $this->assertSame('rifqi.baru@gmail.com', $admin->refresh()->google_email);
    }

    public function test_unregistered_google_account_is_rejected_and_never_becomes_admin(): void
    {
        $this->admin();
        $this->googleReturns('stranger-sub', 'orang.asing@gmail.com');

        $this->returnFromGoogle()->assertRedirect('/admin/login')->assertSessionHasErrors(['google' => 'Akun Google ini tidak terdaftar sebagai admin undangan.']);

        $this->assertGuest();
        $this->assertSame(1, User::count());
        $log = AuditLog::where('action', 'admin.google_login_rejected')->sole();
        $this->assertSame('or***@gmail.com', $log->metadata['email'], 'stranger email is masked');
    }

    public function test_registered_email_with_a_different_google_account_is_rejected(): void
    {
        $this->admin(attributes: ['google_sub' => 'original-sub']);
        $this->googleReturns('another-sub', 'rifqi@example.test');

        $this->returnFromGoogle()->assertSessionHasErrors('google');

        $this->assertGuest();
        $this->assertSame('original-sub', User::sole()->google_sub);
    }

    public function test_unverified_google_email_is_rejected_and_not_linked(): void
    {
        $this->admin();
        $this->googleReturns('google-sub-1', 'rifqi@example.test', verified: false);

        $this->returnFromGoogle()->assertSessionHasErrors(['google' => 'Email akun Google belum terverifikasi.']);

        $this->assertGuest();
        $this->assertNull(User::sole()->google_sub);
    }

    public function test_state_mismatch_is_rejected_by_the_real_provider(): void
    {
        $this->admin();

        $this->withSession(['state' => str_repeat('a', 40), 'admin.google_intent' => 'login'])
            ->get('/admin/auth/google/callback?code=x&state='.str_repeat('b', 40))
            ->assertRedirect('/admin/login')->assertSessionHasErrors('google');

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.google_invalid_state')->count());
    }

    public function test_provider_errors_and_user_cancel_are_handled(): void
    {
        Socialite::fake('google', fn () => throw new InvalidStateException);
        $this->returnFromGoogle()->assertSessionHasErrors('google');

        $this->get('/admin/auth/google/callback?error=access_denied')->assertSessionHasErrors(['google' => 'Masuk dengan Google dibatalkan.']);
        $this->assertGuest();
    }

    public function test_google_tokens_are_never_stored(): void
    {
        $this->admin();
        $this->googleReturns('google-sub-1', 'rifqi@example.test');

        $this->returnFromGoogle();

        $everything = json_encode([DB::table('users')->get(), DB::table('audit_logs')->get(), session()->all()]);
        $this->assertStringNotContainsString('fake-access-token', $everything);
        $this->assertStringNotContainsString('fake-refresh-token', $everything);
    }

    public function test_google_login_sets_no_remember_cookie_and_is_rate_limited(): void
    {
        $this->admin();
        $this->googleReturns('google-sub-1', 'rifqi@example.test');
        $this->returnFromGoogle()->assertCookieMissing(auth()->guard('web')->getRecallerName());
        auth()->guard('web')->logout();

        foreach (range(1, 9) as $ignored) {
            $this->get('/admin/auth/google/redirect');
        }
        $this->get('/admin/auth/google/redirect')->assertStatus(429);
    }

    public function test_sensitive_actions_reauthenticate_with_the_same_google_account(): void
    {
        $admin = $this->admin(attributes: ['google_sub' => 'google-sub-1', 'google_email' => 'rifqi@example.test']);
        $now = now()->getTimestamp();
        $this->actingAs($admin)->withSession(['admin.auth_started_at' => $now, 'admin.last_seen_at' => $now, 'admin.auth_method' => 'google', 'auth.password_confirmed_at' => $now - 3600]);

        $this->get('/admin/exports/guests')->assertRedirect('/admin/user/confirm-password');
        $this->get('/admin/user/confirm-password')->assertInertia(fn ($page) => $page->where('googleLinked', true)->where('hasPassword', false));

        // A different Google account cannot confirm.
        Socialite::fake('google', SocialiteUser::fake(['id' => 'other-sub', 'email' => 'x@gmail.com', 'email_verified' => true]));
        $this->get('/admin/auth/google/confirm')->assertRedirect();
        $this->get('/admin/auth/google/callback?code=x&state=x')->assertRedirect('/admin/user/confirm-password');
        $this->get('/admin/exports/guests')->assertRedirect('/admin/user/confirm-password');

        Socialite::fake('google', SocialiteUser::fake(['id' => 'google-sub-1', 'email' => 'rifqi@example.test', 'email_verified' => true]));
        $this->get('/admin/auth/google/confirm');
        $this->get('/admin/auth/google/callback?code=x&state=x');
        $this->get('/admin/exports/guests')->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'admin.reauthenticated')->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.reauth_failed')->count());
    }

    public function test_google_sessions_still_expire_and_can_be_revoked(): void
    {
        $admin = $this->admin(attributes: ['google_sub' => 'google-sub-1']);
        $this->actingAs($admin)->withSession(['admin.auth_started_at' => now()->subHours(13)->getTimestamp(), 'admin.last_seen_at' => now()->getTimestamp(), 'admin.auth_method' => 'google']);

        $this->get('/admin')->assertRedirect('/admin/login');
        $this->assertGuest();
    }

    public function test_password_sessions_still_require_totp(): void
    {
        $admin = User::factory()->create();
        $now = now()->getTimestamp();
        $this->actingAs($admin)->withSession(['admin.auth_started_at' => $now, 'admin.last_seen_at' => $now, 'admin.auth_method' => 'password']);

        $this->get('/admin')->assertRedirect('/admin/settings/security');
    }

    public function test_google_only_admin_cannot_use_the_password_form(): void
    {
        $admin = $this->admin();

        $this->post('/admin/login', ['email' => $admin->email, 'password' => ''])->assertSessionHasErrors();
        $this->post('/admin/login', ['email' => $admin->email, 'password' => 'apa-saja-123'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_admin_cli_whitelists_google_by_default_and_unlink_works(): void
    {
        $this->assertSame(0, Artisan::call('admin:create', ['email' => 'nadzhifah@example.test', '--name' => 'Nadzhifah']));
        $this->assertStringNotContainsString('sekali)', Artisan::output(), 'no password issued by default');
        $user = User::sole();
        $this->assertNull($user->password);
        $this->assertFalse($user->must_change_password);

        $user->forceFill(['google_sub' => 'sub-x', 'google_linked_at' => now()])->save();
        DB::table('sessions')->insert(['id' => 's1', 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);
        $this->assertSame(0, Artisan::call('admin:unlink-google', ['email' => $user->email, '--force' => true]));
        $this->assertNull($user->refresh()->google_sub);
        $this->assertSame(0, DB::table('sessions')->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.google_unlinked')->count());
    }

    public function test_dev_login_does_not_exist_outside_local(): void
    {
        $this->post('/admin/dev-login')->assertNotFound();
        $this->assertFalse(DevLoginController::available());
        $this->get('/admin/login')->assertInertia(fn ($page) => $page->where('devLogin', null));
    }

    public function test_dev_login_works_only_in_local_for_the_configured_account(): void
    {
        $dev = $this->admin('dev@jalanberdua.test');
        $this->app['env'] = 'local';
        config(['wedding.dev_login' => ['enabled' => true, 'requested' => true, 'email' => 'dev@jalanberdua.test']]);
        Route::middleware('web')->post('admin/dev-login', [DevLoginController::class, 'store']);
        Route::middleware(['web', 'auth'])->post('admin/dev-login/confirm', [DevLoginController::class, 'confirm']);

        // Outside the test environment CSRF is enforced: a cross-site POST is refused.
        $this->withHeader('Sec-Fetch-Site', 'cross-site')->post('/admin/dev-login')->assertStatus(419);
        $this->assertGuest();

        $this->withHeader('Sec-Fetch-Site', 'same-origin')->post('/admin/dev-login')->assertRedirect('/admin');
        $this->assertAuthenticatedAs($dev);
        $this->assertSame('dev', session('admin.auth_method'));
        $this->get('/admin')->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'admin.dev_login')->count());

        // Same request in a non-local environment is refused even if the route exists.
        auth()->guard('web')->logout();
        $this->app['env'] = 'staging';
        $this->withHeader('Sec-Fetch-Site', 'same-origin')->post('/admin/dev-login')->assertNotFound();
    }

    public function test_production_refuses_to_boot_with_dev_login_or_insecure_google_redirect(): void
    {
        $safe = ['app.key' => 'k', 'app.debug' => false, 'app.url' => 'https://x', 'session.secure' => true, 'session.http_only' => true, 'session.encrypt' => true, 'hashing.driver' => 'argon2id', 'database.password' => 'p',
            'wedding.turnstile.site_key' => '0x4AAAAAAAsite', 'wedding.turnstile.secret_key' => '0x4AAAAAAAsecret'];

        $this->assertContains('WEDDING_DEV_LOGIN must be false', EnvironmentGuard::problems([...$safe, 'wedding.dev_login.requested' => true]));
        $this->assertContains('GOOGLE_REDIRECT_URI must use https', EnvironmentGuard::problems([...$safe, 'services.google.client_id' => 'id', 'services.google.redirect' => 'http://x/cb']));
        $this->assertSame([], EnvironmentGuard::problems([...$safe, 'services.google.client_id' => 'id', 'services.google.redirect' => 'https://x/cb']));
    }
}
