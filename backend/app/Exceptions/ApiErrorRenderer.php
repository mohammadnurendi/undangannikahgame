<?php

namespace App\Exceptions;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Context;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Renders every /api/* failure as {code, message, requestId, fieldErrors?} without internals.
 */
class ApiErrorRenderer
{
    public static function render(Throwable $e): JsonResponse
    {
        [$status, $code, $message, $headers] = self::describe($e);
        $body = ['code' => $code, 'message' => $message, 'requestId' => Context::get('request_id')];

        if ($e instanceof ValidationException) {
            $body['fieldErrors'] = array_map(fn (array $messages) => $messages[0], $e->errors());
        }

        return new JsonResponse($body, $status, $headers);
    }

    /** @return array{int, string, string, array<string, string>} */
    private static function describe(Throwable $e): array
    {
        return match (true) {
            $e instanceof ApiException => [$e->status, $e->errorCode, $e->getMessage(), $e->headers],
            $e instanceof ValidationException => [422, 'VALIDATION_FAILED', 'Data yang dikirim belum sesuai.', []],
            $e instanceof AuthenticationException => [401, 'GUEST_SESSION_REQUIRED', 'Sesi tamu tidak ditemukan atau sudah berakhir. Muat ulang halaman.', []],
            $e instanceof AuthorizationException => [403, 'FORBIDDEN', 'Akses ditolak.', []],
            $e instanceof ModelNotFoundException => [404, 'NOT_FOUND', 'Data tidak ditemukan.', []],
            $e instanceof ThrottleRequestsException => [429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar lagi.', self::retryAfter($e)],
            $e instanceof PostTooLargeException => [413, 'PAYLOAD_TOO_LARGE', 'Data yang dikirim terlalu besar.', []],
            $e instanceof QueryException && self::isTransient($e) => [503, 'SERVICE_BUSY', 'Server sedang sibuk. Coba lagi sebentar lagi.', ['Retry-After' => '2']],
            $e instanceof HttpExceptionInterface => [$e->getStatusCode(), self::httpCode($e->getStatusCode()), self::httpMessage($e->getStatusCode()), $e->getHeaders()],
            default => [500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server. Coba lagi nanti.', []],
        };
    }

    /** Lock wait timeout (1205), deadlock (1213) or connection failures are retryable. */
    private static function isTransient(QueryException $e): bool
    {
        $driverCode = (int) ($e->errorInfo[1] ?? 0);

        return in_array($driverCode, [1205, 1213, 2002, 2006], true);
    }

    /** @return array<string, string> */
    private static function retryAfter(ThrottleRequestsException $e): array
    {
        return array_intersect_key($e->getHeaders(), array_flip(['Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining']));
    }

    private static function httpCode(int $status): string
    {
        return match ($status) {
            403 => 'FORBIDDEN',
            404 => 'NOT_FOUND',
            405 => 'METHOD_NOT_ALLOWED',
            419 => 'CSRF_TOKEN_MISMATCH',
            default => 'HTTP_'.$status,
        };
    }

    private static function httpMessage(int $status): string
    {
        return match ($status) {
            403 => 'Akses ditolak.',
            404 => 'Data tidak ditemukan.',
            405 => 'Metode tidak didukung.',
            default => 'Permintaan tidak dapat diproses.',
        };
    }
}
