<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

/**
 * Baseline security headers. HTML gets a nonce-based CSP; JSON gets a deny-all CSP.
 * style-src keeps 'unsafe-inline' because Radix/shadcn components set inline style attributes.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = Vite::useCspNonce();
        $response = $next($request);
        $headers = $response->headers;

        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('X-Frame-Options', 'DENY');
        $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $headers->set('Cross-Origin-Opener-Policy', 'same-origin');
        $headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
        if ($request->isSecure() && app()->isProduction()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        // Admin pages, exports and the guest API are private: never stored by a CDN, proxy or browser cache.
        // Published invitation content sets its own caching (ETag / immutable; preview responses no-store).
        if ($request->is('admin', 'admin/*', 'api/*') && ! $request->is('api/v1/content/published.js', 'api/v1/content/assets/*')) {
            $headers->set('Cache-Control', 'no-store, private');
        }

        $isHtml = str_contains((string) $headers->get('Content-Type'), 'text/html');
        $headers->set('Content-Security-Policy', $isHtml ? $this->htmlPolicy($nonce) : "default-src 'none'; frame-ancestors 'none'");

        return $response;
    }

    private function htmlPolicy(string $nonce): string
    {
        $dev = '';
        if (app()->isLocal() && Vite::isRunningHot()) {
            $origin = rtrim((string) file_get_contents(Vite::hotFile()));
            $dev = ' '.$origin.' '.preg_replace('#^http#', 'ws', $origin);
        }

        return implode('; ', [
            "default-src 'self'",
            "script-src 'self' 'nonce-{$nonce}'".$dev,
            "style-src 'self' 'unsafe-inline'".$dev,
            "img-src 'self' data:",
            "font-src 'self'".$dev,
            "connect-src 'self'".$dev,
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]);
    }
}
