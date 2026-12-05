<?php

namespace App\Gift;

use App\Models\Gift;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Midtrans Snap, SANDBOX ONLY (test money). Endpoints are compiled into config and the key must be a sandbox
 * server key, so this class cannot reach production even if misconfigured. No customer data is sent.
 * Docs: docs.midtrans.com (Snap backend integration, HTTP notification, transaction status API).
 */
class MidtransSandboxProvider implements PaymentProvider
{
    public function name(): string
    {
        return 'midtrans';
    }

    public function environment(): string
    {
        return 'sandbox';
    }

    public function createCheckout(Gift $gift): string
    {
        $response = $this->call(fn () => $this->http()->post((string) config('wedding.gifts.midtrans.snap_url'), [
            'transaction_details' => ['order_id' => $gift->provider_order_id, 'gross_amount' => $gift->amount],
            'enabled_payments' => config('wedding.gifts.midtrans.enabled_payments'),
            'expiry' => ['unit' => 'minutes', 'duration' => (int) config('wedding.gifts.checkout_expiry_minutes')],
            'callbacks' => ['finish' => rtrim((string) config('app.url'), '/').'/?amplop='.$gift->id],
        ]));
        $url = $response->json('redirect_url');
        // Only ever send guests to Midtrans' own sandbox checkout host.
        if ($response->status() !== 201 || ! is_string($url) || ! str_starts_with($url, 'https://app.sandbox.midtrans.com/')) {
            throw new GatewayUnavailable('snap create failed with HTTP '.$response->status());
        }

        return $url;
    }

    public function fetchStatus(Gift $gift): ProviderStatus
    {
        $order = (string) $gift->provider_order_id;
        $response = $this->call(fn () => $this->http()->get(rtrim((string) config('wedding.gifts.midtrans.api_url'), '/').'/v2/'.rawurlencode($order).'/status'));
        $code = (string) $response->json('status_code');

        // No transaction yet: the guest has not picked a method. Snap stops accepting payment after the expiry.
        if ($response->status() === 404 || $code === '404') {
            $grace = $gift->expires_at?->copy()->addMinutes(5);

            return new ProviderStatus($order, $grace !== null && $grace->isPast() ? 'expired' : 'pending', null, null, providerStatus: 'not_found');
        }
        if (! $response->successful() || $response->json('order_id') !== $order) {
            throw new GatewayUnavailable('status check failed with HTTP '.$response->status().' / '.$code);
        }

        $transaction = (string) $response->json('transaction_status');
        $fraud = (string) $response->json('fraud_status');
        $status = match ($transaction) {
            'settlement' => 'paid',
            'capture' => $fraud === 'accept' || $fraud === '' ? 'paid' : 'pending',
            'pending', 'authorize' => 'pending',
            'deny', 'cancel', 'failure' => 'failed',
            'expire' => 'expired',
            'refund', 'partial_refund', 'chargeback', 'partial_chargeback' => 'refunded',
            default => throw new GatewayUnavailable('unknown transaction_status '.$transaction),
        };

        return new ProviderStatus(
            $order, $status, self::rupiah($response->json('gross_amount')), (string) $response->json('currency', 'IDR'),
            self::nullableString($response->json('transaction_id')), self::nullableString($response->json('payment_type')),
            $transaction, str_starts_with($transaction, 'partial_'),
        );
    }

    /** Midtrans signature: SHA512(order_id + status_code + gross_amount + server_key). */
    public function verifiedOrderId(Request $request): ?string
    {
        $order = $request->json('order_id');
        $code = $request->json('status_code');
        $gross = $request->json('gross_amount');
        $signature = $request->json('signature_key');
        if (! is_string($order) || ! is_string($code) || ! is_string($gross) || ! is_string($signature) || $this->key() === null) {
            return null;
        }

        return hash_equals(hash('sha512', $order.$code.$gross.$this->key()), $signature) ? $order : null;
    }

    private function http(): PendingRequest
    {
        $key = $this->key() ?? throw new GatewayUnavailable('MIDTRANS_SERVER_KEY is not a sandbox server key');

        return Http::withBasicAuth($key, '')->acceptJson()->asJson()
            ->timeout((int) config('wedding.gifts.midtrans.timeout_seconds'))->connectTimeout(5);
    }

    /**
     * @param  callable(): Response  $request
     */
    private function call(callable $request): Response
    {
        try {
            return $request();
        } catch (ConnectionException $e) {
            throw new GatewayUnavailable('midtrans unreachable: '.$e->getMessage(), previous: $e);
        }
    }

    /** Sandbox server keys only; anything else (empty, production "Mid-server-…") is refused. */
    private function key(): ?string
    {
        $key = (string) config('wedding.gifts.midtrans.server_key');

        return str_starts_with($key, 'SB-Mid-server-') ? $key : null;
    }

    /** "100000.00" → 100000; fractional rupiah is not something we ever create, so it cannot match. */
    private static function rupiah(mixed $value): ?int
    {
        if (! is_string($value) && ! is_int($value)) {
            return null;
        }

        return preg_match('/^(\d{1,12})(\.0+)?$/', (string) $value, $m) ? (int) $m[1] : null;
    }

    private static function nullableString(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? mb_substr($value, 0, 64) : null;
    }
}
