<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Rejects oversized request bodies before they are used: JSON everywhere, plus an explicit transport limit
 * for the two media upload routes (file + form fields). Final per-kind file limits are checked again later.
 */
class LimitJsonBody
{
    public function handle(Request $request, Closure $next): Response
    {
        $post = $request->isMethod('POST');
        $limit = match (true) {
            $post && $request->is('api/v1/me/memories/audio', 'api/v1/me/memories/video') => config('wedding.memories.transport_limit_bytes'),
            // Proof image + a few short fields.
            $post && $request->is('api/v1/me/manual-gifts') => config('wedding.gifts.proof.max_bytes') + 64 * 1024,
            default => config('wedding.guest.max_json_bytes'),
        };
        if ((int) $request->header('Content-Length', '0') > $limit || strlen($request->getContent()) > $limit) {
            throw new ApiException(413, 'PAYLOAD_TOO_LARGE', 'Data yang dikirim terlalu besar.');
        }

        return $next($request);
    }
}
