<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Local development only: signs in the configured test admin without TOTP.
 * Four locks: the route exists only when enabled, the config is false outside APP_ENV=local,
 * this controller re-checks the runtime environment, and production refuses to boot if requested.
 */
class DevLoginController extends Controller
{
    public static function available(): bool
    {
        return app()->environment('local') && config('wedding.dev_login.enabled') === true && filled(config('wedding.dev_login.email'));
    }

    public static function isDevAccount(?User $user): bool
    {
        return $user !== null && self::available() && $user->email === strtolower((string) config('wedding.dev_login.email'));
    }

    /** Re-authentication for the local test account only (it has neither Google link nor password). */
    public function confirm(Request $request): RedirectResponse
    {
        abort_unless(self::isDevAccount($request->user()), 404);
        $request->session()->put('auth.password_confirmed_at', now()->getTimestamp());
        Audit::record('admin.reauthenticated', $request->user(), null, ['method' => 'dev']);

        return redirect()->intended(route('dashboard'));
    }

    public function store(Request $request): RedirectResponse
    {
        abort_unless(self::available(), 404);

        $user = User::where('email', strtolower((string) config('wedding.dev_login.email')))->first();
        if ($user === null || ! $user->isAdmin()) {
            return redirect()->route('login')->withErrors(['dev' => 'Akun testing lokal belum dibuat. Jalankan admin:create untuk email WEDDING_DEV_LOGIN_EMAIL.']);
        }

        $request->session()->put('admin.login_via', 'dev');
        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        Audit::record('admin.dev_login', $user, $user, ['environment' => app()->environment()]);

        return redirect()->route('dashboard');
    }
}
