<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TwoFactorTest extends TestCase
{
    use RefreshDatabase;

    private function passwordStep(User $user): void
    {
        $this->post('/admin/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/admin/two-factor-challenge');
    }

    public function test_enrolment_requires_a_valid_code_and_stores_the_secret_encrypted(): void
    {
        $user = $this->actingAsAdmin(User::factory()->create());

        $this->post('/admin/user/two-factor-authentication')->assertRedirect();
        $user->refresh();
        $this->assertNotNull($user->two_factor_secret);
        $this->assertNull($user->two_factor_confirmed_at);
        $this->assertDoesNotMatchRegularExpression('/^[A-Z2-7]{16,}$/', $user->two_factor_secret, 'secret must not be stored in plain base32');
        $this->assertDoesNotMatchRegularExpression('/[A-Za-z0-9]{10}-[A-Za-z0-9]{10}/', $user->getRawOriginal('two_factor_recovery_codes'), 'recovery codes must be encrypted');

        // Not confirmed yet: dashboard still locked.
        $this->get('/admin')->assertRedirect('/admin/settings/security');

        $this->post('/admin/user/confirmed-two-factor-authentication', ['code' => '000000'])->assertSessionHasErrorsIn('confirmTwoFactorAuthentication', 'code');
        $this->assertNull($user->refresh()->two_factor_confirmed_at);

        $this->post('/admin/user/confirmed-two-factor-authentication', ['code' => $this->totp($user)])->assertSessionHasNoErrors();
        $this->assertNotNull($user->refresh()->two_factor_confirmed_at);
        $this->get('/admin')->assertOk();
        $this->assertSame(1, AuditLog::where('action', 'admin.2fa_enabled')->count());
    }

    public function test_valid_code_completes_login_and_regenerates_the_session(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->passwordStep($user);
        $before = session()->getId();

        $this->post('/admin/two-factor-challenge', ['code' => $this->totp($user)])->assertRedirect('/admin');

        $this->assertAuthenticatedAs($user);
        $this->assertNotSame($before, session()->getId());
        $this->get('/admin')->assertOk();
        $this->assertSame(1, AuditLog::where(['action' => 'admin.login', 'actor_id' => (string) $user->id])->count());
    }

    public function test_wrong_code_is_rejected(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->passwordStep($user);

        $this->post('/admin/two-factor-challenge', ['code' => '123456'])->assertRedirect('/admin/two-factor-challenge');

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.2fa_failed')->count());
    }

    public function test_expired_code_is_rejected(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->passwordStep($user);

        // Five minutes old: well outside the ±1 step (30 s) window.
        $this->post('/admin/two-factor-challenge', ['code' => $this->totp($user, time() - 300)]);

        $this->assertGuest();
    }

    public function test_a_code_cannot_be_replayed_within_its_window(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $code = $this->totp($user);

        $this->passwordStep($user);
        $this->post('/admin/two-factor-challenge', ['code' => $code]);
        $this->assertAuthenticatedAs($user);
        $this->post('/admin/logout');

        $this->passwordStep($user);
        $this->post('/admin/two-factor-challenge', ['code' => $code]);

        $this->assertGuest();
    }

    public function test_recovery_code_works_exactly_once(): void
    {
        $user = User::factory()->withTwoFactor()->create();

        $this->passwordStep($user);
        $this->post('/admin/two-factor-challenge', ['recovery_code' => 'recovery-code-1'])->assertRedirect('/admin');
        $this->assertAuthenticatedAs($user);
        $this->assertNotContains('recovery-code-1', $user->refresh()->recoveryCodes());
        $this->assertCount(2, $user->recoveryCodes(), 'used code is replaced by a new one');
        $this->post('/admin/logout');

        $this->passwordStep($user);
        $this->post('/admin/two-factor-challenge', ['recovery_code' => 'recovery-code-1']);
        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.recovery_code_used')->count());
    }

    public function test_two_factor_attempts_are_rate_limited(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        $this->passwordStep($user);
        foreach (range(1, 5) as $ignored) {
            $this->post('/admin/two-factor-challenge', ['code' => '000000']);
        }

        $this->post('/admin/two-factor-challenge', ['code' => $this->totp($user)])->assertSessionHasErrors('code');

        $this->assertGuest();
        $this->assertSame(1, AuditLog::where('action', 'admin.2fa_throttled')->count());
    }

    public function test_two_factor_cannot_be_disabled_from_the_dashboard(): void
    {
        $user = $this->actingAsAdmin();

        $this->delete('/admin/user/two-factor-authentication')->assertForbidden();

        $this->assertNotNull($user->refresh()->two_factor_confirmed_at);
    }
}
