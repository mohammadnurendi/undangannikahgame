<?php

namespace App\Guest;

use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * Issues and resolves the opaque guest cookie. The raw token lives only in an HttpOnly
 * cookie; the database stores its SHA-256 hash. Separate from the admin Laravel session.
 */
class GuestSessions
{
    public function fromRequest(Request $request): ?BrowserSession
    {
        $token = $this->rawToken($request);
        if ($token === null) {
            return null;
        }

        $session = BrowserSession::where('token_hash', BrowserSession::hashToken($token))->first();
        if ($session === null || $session->expires_at->isPast()) {
            return null;
        }
        if ($session->blocked_at !== null) {
            throw new ApiException(403, 'SESSION_BLOCKED', 'Sesi ini dinonaktifkan oleh pengelola undangan.');
        }

        if ($session->last_seen_at->lt(now()->subSeconds(config('wedding.guest.touch_interval_seconds')))) {
            $session->forceFill(['last_seen_at' => now(), 'expires_at' => $this->expiry()])->save();
            if ($session->active_profile_id !== null) {
                GuestProfile::whereKey($session->active_profile_id)->update(['last_seen_at' => now()]);
            }
        }

        return $session;
    }

    /** @return array{BrowserSession, string} */
    public function start(): array
    {
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $session = BrowserSession::create([
            'token_hash' => BrowserSession::hashToken($token),
            'last_seen_at' => now(),
            'expires_at' => $this->expiry(),
        ]);

        return [$session, $token];
    }

    public function rawToken(Request $request): ?string
    {
        $token = $request->cookie(config('wedding.guest.cookie'));

        // 32 random bytes in unpadded base64url = 43 characters.
        return is_string($token) && preg_match('/^[A-Za-z0-9_-]{43}$/', $token) ? $token : null;
    }

    public function cookie(string $token, CarbonInterface $expiresAt): Cookie
    {
        return new Cookie(
            name: config('wedding.guest.cookie'),
            value: $token,
            expire: $expiresAt,
            path: '/',
            domain: null,
            secure: config('wedding.guest.secure_cookie'),
            httpOnly: true,
            raw: true,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    /** CSRF token bound to the session, derivable only by someone who can read the cookie. */
    public function csrfToken(string $token): string
    {
        return hash_hmac('sha256', 'guest-csrf|'.$token, (string) config('app.key'));
    }

    private function expiry(): CarbonInterface
    {
        return now()->addDays(config('wedding.guest.session_days'));
    }
}
