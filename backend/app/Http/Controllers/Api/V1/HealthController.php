<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Liveness + database reachability only. No versions, hostnames or error details. */
class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        try {
            DB::select('SELECT 1');
            $database = 'ok';
        } catch (Throwable $e) {
            Log::error('health.database_unreachable', ['error' => $e::class]);
            $database = 'unavailable';
        }

        $ok = $database === 'ok';

        return new JsonResponse(['status' => $ok ? 'ok' : 'degraded', 'checks' => ['database' => $database]], $ok ? 200 : 503, ['Cache-Control' => 'no-store']);
    }
}
