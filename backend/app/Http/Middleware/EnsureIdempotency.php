<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\IdempotencyKey;
use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Optional Idempotency-Key support for retryable guest writes.
 * Same key + same body → stored response replayed; same key + different body → 409.
 * Only successful responses are stored, so failed attempts never consume anything.
 */
class EnsureIdempotency
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = $request->header('Idempotency-Key');
        if ($key === null) {
            return $next($request);
        }
        if (! preg_match('/^[A-Za-z0-9_-]{8,64}$/', $key)) {
            throw new ApiException(422, 'IDEMPOTENCY_KEY_INVALID', 'Idempotency-Key tidak valid.');
        }

        $scope = 'guest:'.$request->user()->getAuthIdentifier().':'.$request->route()->getName();
        $hash = hash('sha256', $request->method().'|'.$request->path().'|'.$request->getContent());

        try {
            $record = IdempotencyKey::create([
                'scope' => $scope,
                'idempotency_key' => $key,
                'request_hash' => $hash,
                'status' => 'processing',
                'expires_at' => now()->addHours(config('wedding.idempotency.ttl_hours')),
            ]);
        } catch (UniqueConstraintViolationException) {
            return $this->replay($scope, $key, $hash);
        }

        $response = $next($request);

        if ($response->isSuccessful() && $response instanceof JsonResponse) {
            $record->update(['status' => 'completed', 'response_status' => $response->getStatusCode(), 'response_body' => $response->getData(true)]);
        } else {
            $record->delete();
        }

        return $response;
    }

    private function replay(string $scope, string $key, string $hash): JsonResponse
    {
        $existing = IdempotencyKey::where(['scope' => $scope, 'idempotency_key' => $key])->firstOrFail();

        if (! hash_equals($existing->request_hash, $hash)) {
            throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key sudah dipakai untuk data yang berbeda.');
        }
        if ($existing->status !== 'completed') {
            // A record left "processing" by a crashed worker must not block retries for 24 hours.
            if ($existing->created_at->lt(now()->subMinute())) {
                $existing->delete();
            }
            throw new ApiException(409, 'IDEMPOTENCY_IN_PROGRESS', 'Permintaan yang sama masih diproses.', ['Retry-After' => '1']);
        }

        return new JsonResponse($existing->response_body, $existing->response_status, ['Idempotent-Replayed' => 'true']);
    }
}
