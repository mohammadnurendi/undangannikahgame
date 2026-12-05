<?php

namespace App\Http\Controllers\Api\V1;

use App\Gift\GatewayUnavailable;
use App\Gift\GiftLedger;
use App\Gift\MidtransSandboxProvider;
use App\Http\Controllers\Controller;
use App\Models\Gift;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Provider notifications. No session/CSRF (server-to-server); the signature is the only way in, and even a
 * valid notification only triggers a server-side status fetch. Non-2xx makes the provider retry later.
 */
class GiftWebhookController extends Controller
{
    public function __invoke(Request $request, GiftLedger $ledger, string $provider): JsonResponse
    {
        $gateway = GiftLedger::provider();
        if ($gateway === null || $gateway->name() !== $provider) {
            return new JsonResponse(['code' => 'NOT_FOUND'], 404);
        }
        $order = $gateway->verifiedOrderId($request);
        if ($order === null) {
            $unconfigured = $gateway instanceof MidtransSandboxProvider && ! MidtransSandboxProvider::canVerifyNotifications();
            Log::warning('gift.webhook_rejected', ['provider' => $provider, 'reason' => $unconfigured ? 'signature_secret_key_missing' : 'signature']);

            return new JsonResponse(['code' => 'INVALID_SIGNATURE'], 401);
        }
        $gift = Gift::where('provider', $provider)->where('provider_order_id', $order)->first();
        if ($gift === null) {
            Log::warning('gift.webhook_rejected', ['provider' => $provider, 'reason' => 'unknown_order']);

            return new JsonResponse(['code' => 'UNKNOWN_ORDER'], 404);
        }

        try {
            // The same body redelivered is a no-op; a different body for the same order is a new event.
            $ledger->sync($gift, 'provider', hash('sha256', $provider.'|'.$request->getContent()));
        } catch (GatewayUnavailable $e) {
            Log::warning('gift.webhook_deferred', ['gift' => $gift->id, 'error' => $e->getMessage()]);

            return new JsonResponse(['code' => 'RETRY_LATER'], 503);
        }

        return new JsonResponse(['ok' => true]);
    }
}
