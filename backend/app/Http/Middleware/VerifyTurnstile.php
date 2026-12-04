<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Cloudflare Turnstile, verified server-side. Disabled when TURNSTILE_SECRET_KEY is empty.
 * Fails closed when enabled: no token, invalid token or verification outage → request refused.
 */
class VerifyTurnstile
{
    public function handle(Request $request, Closure $next): Response
    {
        $secret = (string) config('wedding.turnstile.secret_key');
        if ($secret === '') {
            return $next($request);
        }

        $token = $request->header('X-Turnstile-Token');
        if (! is_string($token) || $token === '' || strlen($token) > 2048) {
            throw new ApiException(403, 'CHALLENGE_REQUIRED', 'Verifikasi keamanan diperlukan. Muat ulang halaman lalu coba lagi.');
        }

        try {
            $result = Http::asForm()->timeout(5)->post(config('wedding.turnstile.verify_url'), [
                'secret' => $secret,
                'response' => $token,
                'remoteip' => $request->ip(),
            ])->json();
        } catch (Throwable $e) {
            Log::warning('turnstile.unavailable', ['error' => $e::class]);
            throw new ApiException(503, 'CHALLENGE_UNAVAILABLE', 'Verifikasi keamanan sedang tidak tersedia. Coba lagi sebentar lagi.', ['Retry-After' => '5']);
        }

        if (($result['success'] ?? false) !== true) {
            throw new ApiException(403, 'CHALLENGE_FAILED', 'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.');
        }

        return $next($request);
    }
}
