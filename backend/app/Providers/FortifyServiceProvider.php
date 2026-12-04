<?php

namespace App\Providers;

use App\Http\Controllers\Auth\DevLoginController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Laravel\Fortify\Events\RecoveryCodeReplaced;
use Laravel\Fortify\Events\RecoveryCodesGenerated;
use Laravel\Fortify\Events\TwoFactorAuthenticationConfirmed;
use Laravel\Fortify\Events\TwoFactorAuthenticationEnabled;
use Laravel\Fortify\Events\TwoFactorAuthenticationFailed;
use Laravel\Fortify\Fortify;

class FortifyServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $this->configureViews();
        $this->configureRateLimiting();
        $this->configureAuditTrail();
    }

    /**
     * Only login, 2FA challenge and password confirmation pages exist.
     * No registration and no e-mail password reset (admins are reset with `php artisan admin:reset-password`).
     */
    private function configureViews(): void
    {
        Fortify::loginView(fn (Request $request) => Inertia::render('auth/login', [
            'status' => $request->session()->get('status'),
            'googleEnabled' => GoogleAuthController::configured(),
            'devLogin' => DevLoginController::available() ? (string) config('wedding.dev_login.email') : null,
        ]));

        Fortify::twoFactorChallengeView(fn () => Inertia::render('auth/two-factor-challenge'));

        Fortify::confirmPasswordView(fn (Request $request) => Inertia::render('auth/confirm-password', [
            'hasPassword' => $request->user()?->hasPassword() ?? false,
            'googleLinked' => GoogleAuthController::configured() && $request->user()?->google_sub !== null,
            'devConfirm' => DevLoginController::isDevAccount($request->user()),
        ]));
    }

    /**
     * Fortify applies these through `throttle:*` route middleware, so its Lockout event never fires.
     * The response callbacks therefore audit the block and answer in Indonesian.
     */
    private function configureRateLimiting(): void
    {
        $blocked = fn (string $action, string $field) => function (Request $request, array $headers) use ($action, $field) {
            Audit::record($action, null, null, ['email' => Str::lower((string) $request->input('email', ''))]);
            $seconds = (int) ($headers['Retry-After'] ?? 60);

            return back()->withErrors([$field => "Terlalu banyak percobaan. Coba lagi dalam {$seconds} detik."])->withHeaders($headers);
        };

        RateLimiter::for('google-login', fn (Request $request) => Limit::perMinute(10)->by('google|'.$request->ip()));

        // Per password-verified user: TOTP and recovery codes share this limiter.
        RateLimiter::for('two-factor', fn (Request $request) => Limit::perMinute(5)
            ->by('2fa|'.$request->session()->get('login.id'))
            ->response($blocked('admin.2fa_throttled', 'code')));

        RateLimiter::for('login', function (Request $request) use ($blocked) {
            $email = Str::transliterate(Str::lower((string) $request->input(Fortify::username())));

            return [
                Limit::perMinute(5)->by('login|'.$email.'|'.$request->ip())->response($blocked('admin.login_throttled', 'email')),
                Limit::perMinute(20)->by('login-ip|'.$request->ip())->response($blocked('admin.login_throttled', 'email')),
            ];
        });
    }

    private function configureAuditTrail(): void
    {
        Event::listen(function (Login $event) {
            if (! $event->user instanceof User) {
                return;
            }
            $event->user->forceFill(['last_login_at' => now()])->save();
            $now = now()->getTimestamp();
            // google | dev | password. Only password sessions must also pass TOTP (EnsureAdminSecurity).
            $method = session()->pull('admin.login_via', 'password');
            // The sign-in itself just proved control of the account, so the re-auth window starts fresh.
            session()->put(['admin.auth_started_at' => $now, 'admin.last_seen_at' => $now, 'auth.password_confirmed_at' => $now, 'admin.auth_method' => $method]);
            Audit::record('admin.login', $event->user, null, ['method' => $method]);
        });

        Event::listen(fn (Logout $event) => $event->user instanceof User ? Audit::record('admin.logout', $event->user) : null);
        Event::listen(fn (Failed $event) => $event->guard === 'web'
            ? Audit::record('admin.login_failed', $event->user instanceof User ? $event->user : null, null, ['email' => Str::lower((string) ($event->credentials['email'] ?? ''))])
            : null);

        Event::listen(fn (TwoFactorAuthenticationEnabled $event) => Audit::record('admin.2fa_setup_started', $event->user));
        Event::listen(fn (TwoFactorAuthenticationConfirmed $event) => Audit::record('admin.2fa_enabled', $event->user));
        Event::listen(fn (TwoFactorAuthenticationFailed $event) => Audit::record('admin.2fa_failed', $event->user));
        Event::listen(fn (RecoveryCodesGenerated $event) => Audit::record('admin.recovery_codes_generated', $event->user));
        Event::listen(fn (RecoveryCodeReplaced $event) => Audit::record('admin.recovery_code_used', $event->user));
    }
}
