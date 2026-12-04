<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_registration_and_email_password_reset_do_not_exist(): void
    {
        foreach (['/register', '/admin/register', '/admin/forgot-password', '/admin/reset-password/token', '/admin/email/verify'] as $uri) {
            $this->get($uri)->assertNotFound();
        }
        $this->post('/admin/register', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'password', 'password_confirmation' => 'password'])->assertNotFound();
        $this->assertSame(0, User::count());
    }

    public function test_login_page_renders(): void
    {
        $this->get('/admin/login')->assertOk()->assertInertia(fn ($page) => $page->component('auth/login'));
    }

    public function test_wrong_password_is_rejected_and_audited_without_the_password(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'salah-sekali'])->assertSessionHasErrors('email');

        $this->assertGuest();
        $log = AuditLog::where('action', 'admin.login_failed')->sole();
        $this->assertSame($user->email, $log->metadata['email']);
        $this->assertStringNotContainsString('salah-sekali', json_encode($log->metadata));
    }

    public function test_password_alone_never_reaches_the_dashboard_when_2fa_is_enrolled(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/admin/two-factor-challenge');

        $this->assertGuest();
        $this->get('/admin')->assertRedirect('/admin/login');
    }

    public function test_admin_without_2fa_is_forced_to_enrol_before_any_dashboard_page(): void
    {
        $user = User::factory()->create();

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/admin');
        $this->assertAuthenticatedAs($user);

        foreach (['/admin', '/admin/audit-log', '/admin/settings/profile', '/admin/settings/appearance'] as $uri) {
            $this->get($uri)->assertRedirect('/admin/settings/security');
        }
        $this->get('/admin/settings/security')->assertOk()->assertInertia(fn ($page) => $page->component('settings/security')->where('twoFactorEnabled', false));
    }

    public function test_remember_me_is_ignored(): void
    {
        $user = User::factory()->create();

        $response = $this->post('/admin/login', ['email' => $user->email, 'password' => 'password', 'remember' => 'on']);

        // No long-lived recaller cookie, so session expiry cannot be bypassed.
        $response->assertCookieMissing(auth()->guard('web')->getRecallerName());
    }

    public function test_session_id_is_regenerated_on_login_to_prevent_fixation(): void
    {
        $user = User::factory()->create();
        $this->get('/admin/login');
        $before = session()->getId();

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password']);

        $this->assertNotSame($before, session()->getId());
    }

    public function test_logout_ends_the_session_and_is_audited(): void
    {
        $user = $this->actingAsAdmin();

        $this->post('/admin/logout')->assertRedirect();

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where(['action' => 'admin.logout', 'actor_id' => (string) $user->id])->count());
    }

    public function test_login_is_rate_limited_and_the_block_is_audited(): void
    {
        $user = User::factory()->create();
        foreach (range(1, 5) as $ignored) {
            $this->post('/admin/login', ['email' => $user->email, 'password' => 'salah']);
        }

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertStringStartsWith('Terlalu banyak percobaan.', session('errors')->first('email'));

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.login_throttled')->count());
    }
}
