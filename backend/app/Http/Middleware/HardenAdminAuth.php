<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applied to Fortify's own routes:
 *  - "remember me" is ignored so a long-lived cookie can never bypass session expiry,
 *  - 2FA cannot be switched off from the dashboard (it is mandatory); lost devices are
 *    handled by `php artisan admin:reset-2fa`.
 */
class HardenAdminAuth
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->routeIs('two-factor.disable')) {
            abort(403, 'Autentikasi dua faktor wajib dan tidak dapat dinonaktifkan.');
        }

        $request->merge(['remember' => false]);

        return $next($request);
    }
}
