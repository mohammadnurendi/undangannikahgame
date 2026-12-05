<?php

namespace App\Gift;

use App\Models\Gift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Local/E2E stand-in for a gateway: no money moves. Its "provider side" lives in the cache, its checkout is
 * the clearly labelled /mock-checkout page and its notifications are HMAC-signed like a real webhook, so the
 * whole server path (signature → re-fetch → checks → transition) is exercised. Refused in production.
 */
class MockProvider implements PaymentProvider
{
    public const SIMULATIONS = ['paid', 'failed', 'expired', 'refunded'];

    public function name(): string
    {
        return 'mock';
    }

    public function environment(): string
    {
        return 'mock';
    }

    public function createCheckout(Gift $gift): string
    {
        Cache::put($this->cacheKey((string) $gift->provider_order_id), ['status' => 'pending', 'amount' => $gift->amount], now()->addDays(2));

        return '/mock-checkout/'.$gift->provider_order_id;
    }

    public function fetchStatus(Gift $gift): ProviderStatus
    {
        $order = (string) $gift->provider_order_id;
        $state = Cache::get($this->cacheKey($order)) ?? throw new GatewayUnavailable('mock transaction not found');
        $status = $state['status'] === 'pending' && $gift->expires_at?->isPast() ? 'expired' : $state['status'];

        return new ProviderStatus($order, $status, (int) $state['amount'], 'IDR', 'mock-'.$order, 'mock_qris', $status);
    }

    public function verifiedOrderId(Request $request): ?string
    {
        $signature = (string) $request->header('X-Mock-Signature');
        $order = $request->json('order_id');

        return is_string($order) && hash_equals($this->sign($request->getContent()), $signature) ? $order : null;
    }

    /**
     * What the fake provider does when the tester presses a button: changes its own state and returns the
     * signed notification it would send. $amount lets tests simulate a tampered amount.
     *
     * @return array{body: string, signature: string}
     */
    public function simulate(string $order, string $status, ?int $amount = null): array
    {
        $state = Cache::get($this->cacheKey($order)) ?? throw new GatewayUnavailable('mock transaction not found');
        Cache::put($this->cacheKey($order), ['status' => $status, 'amount' => $amount ?? $state['amount']], now()->addDays(2));
        $body = (string) json_encode(['order_id' => $order, 'status' => $status, 'nonce' => bin2hex(random_bytes(8))]);

        return ['body' => $body, 'signature' => $this->sign($body)];
    }

    public function sign(string $body): string
    {
        return hash_hmac('sha256', $body, 'mock-gift|'.config('app.key'));
    }

    private function cacheKey(string $order): string
    {
        return 'gift-mock:'.$order;
    }
}
