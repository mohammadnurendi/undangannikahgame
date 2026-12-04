<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Rejects oversized JSON bodies before parsing (media uploads get their own limits in Phase 4). */
class LimitJsonBody
{
    public function handle(Request $request, Closure $next): Response
    {
        $limit = config('wedding.guest.max_json_bytes');
        if ((int) $request->header('Content-Length', '0') > $limit || strlen($request->getContent()) > $limit) {
            throw new ApiException(413, 'PAYLOAD_TOO_LARGE', 'Data yang dikirim terlalu besar.');
        }

        return $next($request);
    }
}
