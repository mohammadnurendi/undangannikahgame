<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminSessionSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function seedSessionRows(User $user, int $count): void
    {
        foreach (range(1, $count) as $i) {
            DB::table('sessions')->insert(['id' => "other-device-{$user->id}-{$i}", 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);
        }
    }

    public function test_absolute_session_lifetime_logs_the_admin_out(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->actingAs($user)->withSession([
            'admin.auth_started_at' => now()->subHours(13)->getTimestamp(),
            'admin.last_seen_at' => now()->getTimestamp(),
        ]);

        $this->get('/admin')->assertRedirect('/admin/login');

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.session_expired')->count());
    }

    public function test_idle_session_lifetime_logs_the_admin_out(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->actingAs($user)->withSession([
            'admin.auth_started_at' => now()->getTimestamp(),
            'admin.last_seen_at' => now()->subMinutes(61)->getTimestamp(),
        ]);

        $this->get('/admin')->assertRedirect('/admin/login');
        $this->assertGuest();
    }

    public function test_activity_within_limits_keeps_the_session(): void
    {
        $this->actingAsAdmin();

        $this->get('/admin')->assertOk()->assertInertia(fn ($page) => $page->component('dashboard'));
    }

    public function test_revoking_sessions_ends_every_session_of_that_admin(): void
    {
        $user = $this->actingAsAdmin();
        $other = User::factory()->withTwoFactor()->create();
        $this->seedSessionRows($user, 2);
        $this->seedSessionRows($other, 1);

        $this->delete('/admin/settings/sessions')->assertRedirect('/admin/login');

        $this->assertGuest();
        $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
        $this->assertSame(1, DB::table('sessions')->where('user_id', $other->id)->count(), 'other admins are untouched');
        $this->assertSame(1, AuditLog::where('action', 'admin.sessions_revoked')->count());
    }

    public function test_revoking_sessions_requires_recent_password_confirmation(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $now = now()->getTimestamp();
        $this->actingAs($user)->withSession(['admin.auth_started_at' => $now, 'admin.last_seen_at' => $now, 'auth.password_confirmed_at' => $now - 3600]);

        $this->delete('/admin/settings/sessions')->assertRedirect('/admin/user/confirm-password');
    }

    public function test_bootstrapped_admin_must_change_the_password_first(): void
    {
        $user = $this->actingAsAdmin(User::factory()->withTwoFactor()->create(['must_change_password' => true]));
        $this->seedSessionRows($user, 1);

        $this->get('/admin')->assertRedirect('/admin/settings/security');
        $this->get('/admin/settings/security')->assertInertia(fn ($page) => $page->where('mustChangePassword', true));

        $this->put('/admin/settings/password', [
            'current_password' => 'password',
            'password' => 'Kata-Sandi-Baru-2026',
            'password_confirmation' => 'Kata-Sandi-Baru-2026',
        ])->assertSessionHasNoErrors();

        $user->refresh();
        $this->assertFalse($user->must_change_password);
        $this->assertTrue(Hash::check('Kata-Sandi-Baru-2026', $user->password));
        $this->assertStringStartsWith('$argon2id$', $user->password);
        $this->assertSame(0, DB::table('sessions')->where('id', "other-device-{$user->id}-1")->count(), 'other sessions end on password change');
        $this->get('/admin')->assertOk();
    }

    public function test_password_change_rejects_wrong_current_password_and_short_passwords(): void
    {
        $this->actingAsAdmin();

        $this->put('/admin/settings/password', ['current_password' => 'salah', 'password' => 'Kata-Sandi-Baru-2026', 'password_confirmation' => 'Kata-Sandi-Baru-2026'])
            ->assertSessionHasErrors('current_password');
        $this->put('/admin/settings/password', ['current_password' => 'password', 'password' => 'pendek', 'password_confirmation' => 'pendek'])
            ->assertSessionHasErrors('password');
    }

    public function test_admin_forms_reject_requests_without_csrf_token_or_same_origin(): void
    {
        // Laravel skips CSRF in unit tests; re-enable it to prove the real behaviour.
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery
        {
            protected function runningUnitTests()
            {
                return false;
            }
        });
        $user = User::factory()->create();

        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertStatus(419);
        $this->withHeader('Sec-Fetch-Site', 'cross-site')->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertStatus(419);
        $this->assertGuest();

        $this->withHeader('Sec-Fetch-Site', 'same-origin')->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/admin');
    }

    public function test_dashboard_pages_require_authentication(): void
    {
        foreach (['/admin', '/admin/audit-log', '/admin/settings/security'] as $uri) {
            $this->get($uri)->assertRedirect('/admin/login');
        }
    }

    public function test_guest_cookie_gives_no_access_to_the_dashboard(): void
    {
        $guest = $this->startGuestSession();

        $this->withUnencryptedCookie('jb_guest', $guest['token'])->get('/admin')->assertRedirect('/admin/login');
    }

    public function test_overview_and_audit_log_show_real_data(): void
    {
        $guest = $this->startGuestSession();
        $this->createProfile($guest, 'Satu');
        $this->createProfile($guest, 'Dua');
        $this->flushHeaders();
        $this->actingAsAdmin();

        $this->get('/admin')->assertInertia(fn ($page) => $page->component('dashboard')
            ->where('stats.guestProfiles', 2)
            ->where('stats.browserSessions', 1)
            ->where('stats.adminsWithTwoFactor', 1));

        $this->get('/admin/audit-log?action=guest.')->assertInertia(fn ($page) => $page->component('audit-log')
            ->where('logs.total', 2)
            ->where('filters.action', 'guest.'));
        $this->get('/admin/audit-log?action='.urlencode("x' OR 1=1"))->assertSessionHasErrors('action');
        $this->assertSame(2, GuestProfile::count());
    }

    public function test_profile_update_is_audited(): void
    {
        $user = $this->actingAsAdmin();

        $this->patch('/admin/settings/profile', ['name' => 'Rifqi', 'email' => $user->email])->assertSessionHasNoErrors();

        $this->assertSame('Rifqi', $user->refresh()->name);
        $this->assertSame(['name'], AuditLog::where('action', 'admin.profile_updated')->sole()->metadata['fields']);
    }
}
