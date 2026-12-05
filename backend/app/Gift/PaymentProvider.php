<?php

namespace App\Gift;

use App\Models\Gift;
use Illuminate\Http\Request;

/**
 * A hosted-checkout payment gateway. The browser is never trusted: a gift becomes paid only from a status
 * the server fetched itself (fetchStatus), never from a redirect or the body of a notification.
 */
interface PaymentProvider
{
    /** Short name used in URLs and the gifts.provider column (mock | midtrans). */
    public function name(): string;

    /** mock | sandbox (live is not implemented on purpose). */
    public function environment(): string;

    /**
     * Creates the hosted checkout for a pending gift.
     *
     * @return string URL the guest is sent to
     *
     * @throws GatewayUnavailable
     */
    public function createCheckout(Gift $gift): string;

    /** @throws GatewayUnavailable */
    public function fetchStatus(Gift $gift): ProviderStatus;

    /** Order id of a notification whose signature is valid, or null for anything forged or malformed. */
    public function verifiedOrderId(Request $request): ?string;
}
