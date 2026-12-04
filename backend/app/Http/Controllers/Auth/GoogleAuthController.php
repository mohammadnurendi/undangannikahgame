<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Laravel\Socialite\AbstractUser;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\AbstractProvider;
use Laravel\Socialite\Two\InvalidStateException;
use Symfony\Component\HttpFoundation\RedirectResponse as SymfonyRedirect;
use Throwable;

/**
 * Admin sign-in with Google (OpenID Connect via Socialite).
 *  - Only pre-registered admins (whitelist created with `php artisan admin:create`) get in; new
 *    Google users never become admins.
 *  - Identity is Google's stable `sub`. An admin is linked once: verified Google email equals the
 *    registered email and the account has no `sub` yet. Afterwards only that `sub` is accepted.
 *  - Scopes: openid, email, profile. Access/refresh tokens are used in memory only, never stored.
 *  - OAuth `state` is stored in the session and checked by Socialite (InvalidStateException).
 */
class GoogleAuthController extends Controller
{
    private const REJECTED = 'Akun Google ini tidak terdaftar sebagai admin undangan.';

    public function redirect(Request $request): SymfonyRedirect|RedirectResponse
    {
        if (Auth::guard('web')->check()) {
            return redirect()->route('dashboard');
        }
        abort_unless(self::configured(), 404);
        $request->session()->put('admin.google_intent', 'login');

        return self::driver()->with(['prompt' => 'select_account'])->redirect();
    }

    /** Step-up re-authentication for sensitive actions: must come back as the same Google account. */
    public function confirm(Request $request): SymfonyRedirect|RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(self::configured() && $user->google_sub !== null, 404);
        $request->session()->put('admin.google_intent', 'confirm');

        return self::driver()->with(['prompt' => 'select_account', 'login_hint' => $user->google_email ?? $user->email])->redirect();
    }

    public function callback(Request $request): RedirectResponse
    {
        abort_unless(self::configured(), 404);
        $intent = $request->session()->pull('admin.google_intent', 'login');

        if ($request->filled('error')) {
            return $this->fail('google_cancelled', 'Masuk dengan Google dibatalkan.', ['error' => Str::limit((string) $request->query('error'), 40, '')]);
        }

        try {
            $google = Socialite::driver('google')->user();
        } catch (InvalidStateException) {
            return $this->fail('google_invalid_state', 'Sesi login kedaluwarsa atau tidak valid. Silakan coba lagi.');
        } catch (Throwable $e) {
            report($e);

            return $this->fail('google_error', 'Google tidak dapat dihubungi. Coba lagi sebentar lagi.');
        }

        $sub = (string) $google->getId();
        $email = Str::lower(trim((string) $google->getEmail()));
        $raw = $google instanceof AbstractUser ? $google->getRaw() : [];
        $verified = filter_var($raw['email_verified'] ?? false, FILTER_VALIDATE_BOOL);

        if ($sub === '' || $email === '' || ! $verified) {
            return $this->fail('google_email_unverified', 'Email akun Google belum terverifikasi.', ['email' => self::mask($email)]);
        }

        return $intent === 'confirm' ? $this->confirmed($request, $sub) : $this->login($request, $sub, $email);
    }

    private function login(Request $request, string $sub, string $email): RedirectResponse
    {
        $user = User::where('google_sub', $sub)->first();

        if ($user === null) {
            // First Google sign-in of a whitelisted admin: link only an account that has no sub yet.
            $user = User::where('email', $email)->whereNull('google_sub')->first();
            if ($user !== null && $user->isAdmin()) {
                $user->forceFill(['google_sub' => $sub, 'google_email' => $email, 'google_linked_at' => now()])->save();
                Audit::record('admin.google_linked', $user, $user, ['google_email' => $email]);
            }
        }

        if ($user === null || ! $user->isAdmin() || $user->google_sub !== $sub) {
            return $this->fail('google_login_rejected', self::REJECTED, ['email' => self::mask($email)]);
        }
        if ($user->google_email !== $email) {
            $user->forceFill(['google_email' => $email])->save();
        }

        // Read by the Login listener: session timers start, and this session needs no TOTP.
        $request->session()->put('admin.login_via', 'google');
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return redirect()->intended(route('dashboard'));
    }

    private function confirmed(Request $request, string $sub): RedirectResponse
    {
        /** @var User|null $user */
        $user = $request->user();
        if ($user === null || $user->google_sub === null || ! hash_equals($user->google_sub, $sub)) {
            Audit::record('admin.reauth_failed', $user, null, ['method' => 'google']);

            return redirect()->route('password.confirm')->withErrors(['google' => 'Konfirmasi harus memakai akun Google yang sama dengan akun admin ini.']);
        }

        $request->session()->put('auth.password_confirmed_at', now()->getTimestamp());
        Audit::record('admin.reauthenticated', $user, null, ['method' => 'google']);

        return redirect()->intended(route('dashboard'));
    }

    /** @param  array<string, mixed>  $metadata */
    private function fail(string $reason, string $message, array $metadata = []): RedirectResponse
    {
        Audit::record('admin.'.$reason, null, null, $metadata);

        return redirect()->route('login')->withErrors(['google' => $message]);
    }

    /**
     * Typed for static analysis only: in tests Socialite returns a FakeProvider that forwards
     * with() to the real provider, so no native return type here.
     *
     * @return AbstractProvider
     */
    private static function driver()
    {
        /** @var AbstractProvider $driver */
        $driver = Socialite::driver('google');

        return $driver;
    }

    public static function configured(): bool
    {
        return filled(config('services.google.client_id')) && filled(config('services.google.client_secret'));
    }

    /** "rifqi@gmail.com" → "ri***@gmail.com": enough to investigate, without storing a stranger's full address. */
    private static function mask(string $email): string
    {
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return $email === '' ? '' : Str::substr($local, 0, 2).'***@'.$domain;
    }
}
