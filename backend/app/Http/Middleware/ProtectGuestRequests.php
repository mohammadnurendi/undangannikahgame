<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Guest\GuestSessions;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * CSRF defence for the guest JSON API (two layers):
 *  1. Fetch Metadata / Origin must be same-origin when the browser sends them.
 *  2. X-CSRF-Token must equal the HMAC of the guest cookie (skipped with ":origin" for POST /session).
 */
class ProtectGuestRequests
{
    public function __construct(private readonly GuestSessions $sessions) {}

    public function handle(Request $request, Closure $next, string $mode = 'token'): Response
    {
        if (in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return $next($request);
        }

        if (! $this->sameOrigin($request)) {
            throw new ApiException(403, 'ORIGIN_NOT_ALLOWED', 'Permintaan ditolak karena berasal dari situs lain.');
        }

        if ($mode === 'token') {
            $token = $this->sessions->rawToken($request);
            $header = $request->header('X-CSRF-Token');
            if ($token === null || ! is_string($header) || ! hash_equals($this->sessions->csrfToken($token), $header)) {
                throw new ApiException(419, 'CSRF_TOKEN_MISMATCH', 'Sesi halaman sudah kedaluwarsa. Muat ulang halaman lalu coba lagi.');
            }
        }

        return $next($request);
    }

    private function sameOrigin(Request $request): bool
    {
        $site = $request->header('Sec-Fetch-Site');
        if ($site !== null) {
            return $site === 'same-origin';
        }

        $origin = $request->header('Origin');
        if ($origin !== null) {
            $app = parse_url((string) config('app.url'));
            $expected = ($app['scheme'] ?? 'http').'://'.($app['host'] ?? '').(isset($app['port']) ? ':'.$app['port'] : '');

            return hash_equals(strtolower($expected), strtolower($origin));
        }

        // Neither header: not a browser cross-site request (browsers always send Origin on cross-origin POST).
        return true;
    }
}
