<?php

namespace App\Http\Middleware;

use App\Models\User;
use App\Support\Audit;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Gate for every dashboard route:
 *  - idle and absolute session lifetime (Laravel alone has no absolute lifetime),
 *  - for sessions that signed in with a password: forced password change after bootstrap/reset and
 *    confirmed TOTP before any dashboard data is reachable. Google sign-in (whitelisted, verified
 *    account) and the local-only dev login do not require TOTP (owner decision, Phase 2.1).
 * Only the security settings page stays reachable while a requirement is pending.
 */
class EnsureAdminSecurity
{
    private const SETUP_ROUTES = ['security.edit', 'user-password.update'];

    public function handle(Request $request, Closure $next): Response
    {
        /** @var User $user */
        $user = $request->user();
        $session = $request->session();
        $now = now()->getTimestamp();

        $started = (int) $session->get('admin.auth_started_at', 0);
        $lastSeen = (int) $session->get('admin.last_seen_at', $started);
        if ($now - $started > config('wedding.admin.absolute_session_minutes') * 60
            || $now - $lastSeen > config('wedding.admin.idle_session_minutes') * 60) {
            Audit::record('admin.session_expired', $user);
            Auth::guard('web')->logout();
            $session->invalidate();
            $session->regenerateToken();

            return redirect()->route('login')->with('status', 'Sesi berakhir. Silakan masuk kembali.');
        }
        $session->put('admin.last_seen_at', $now);

        if ($request->routeIs(...self::SETUP_ROUTES)) {
            return $next($request);
        }
        $viaPassword = $session->get('admin.auth_method', 'password') === 'password';
        if ($viaPassword && ($user->must_change_password || ! $user->hasEnabledTwoFactorAuthentication())) {
            return redirect()->route('security.edit');
        }

        return $next($request);
    }
}
