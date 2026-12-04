<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\PasswordUpdateRequest;
use App\Http\Requests\Settings\TwoFactorAuthenticationRequest;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Fortify\Features;

class SecurityController extends Controller
{
    /**
     * Show the user's security settings page.
     */
    public function edit(TwoFactorAuthenticationRequest $request): Response
    {
        $props = [
            'canManageTwoFactor' => Features::canManageTwoFactorAuthentication(),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
            'mustChangePassword' => $request->user()->must_change_password,
            'authMethod' => $request->session()->get('admin.auth_method', 'password'),
            'hasPassword' => $request->user()->hasPassword(),
            'googleEmail' => $request->user()->google_sub !== null ? $request->user()->google_email : null,
        ];

        if (Features::canManageTwoFactorAuthentication()) {
            $request->ensureStateIsValid();

            $props['twoFactorEnabled'] = $request->user()->hasEnabledTwoFactorAuthentication();
            $props['requiresConfirmation'] = Features::optionEnabled(Features::twoFactorAuthentication(), 'confirm');
        }

        return Inertia::render('settings/security', $props);
    }

    /**
     * Update the user's password.
     */
    public function update(PasswordUpdateRequest $request): RedirectResponse
    {
        $user = $request->user();
        $user->forceFill(['password' => $request->password, 'must_change_password' => false])->save();

        // A new password ends every other session of this admin.
        DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', $request->session()->getId())->delete();
        Audit::record('admin.password_changed', $user, $user);

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Kata sandi diperbarui. Sesi di perangkat lain telah diakhiri.']);

        return back();
    }

    /**
     * Sign this admin out everywhere, including the current browser.
     */
    public function destroySessions(Request $request): RedirectResponse
    {
        $user = $request->user();

        DB::table('sessions')->where('user_id', $user->id)->delete();
        $user->forceFill(['remember_token' => Str::random(60)])->save();
        Audit::record('admin.sessions_revoked', $user, $user);

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')->with('status', 'Semua sesi telah diakhiri. Silakan masuk kembali.');
    }
}
