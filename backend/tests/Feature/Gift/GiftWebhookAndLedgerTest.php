<?php

namespace Tests\Feature\Gift;

use App\Gift\GiftLedger;
use App\Gift\MockProvider;
use App\Models\Gift;
use App\Models\GiftEvent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use LogicException;
use RuntimeException;
use Tests\TestCase;

class GiftWebhookAndLedgerTest extends TestCase
{
    use GiftTestHelpers, RefreshDatabase;

    private const SB_KEY = 'SB-Mid-server-TESTONLY0000000000000';

    // Fake test values only. Since 28 Oct 2026 notifications are signed with the Signature Secret Key, not the Server Key.
    private const SIG_KEY = 'TEST-signature-secret-current';

    private const SIG_KEY_OLD = 'TEST-signature-secret-previous';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
        config(['wedding.gifts.provider' => 'mock']);
    }

    private function pendingGift(int $amount = 100_000): Gift
    {
        $this->startCheckout($this->giftGuest(), $amount)->assertCreated();

        return Gift::where('source', 'gateway')->latest('created_at')->latest('id')->firstOrFail();
    }

    private function raw(string $provider, string $body, array $headers = [])
    {
        $this->flushHeaders();
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        foreach ($headers as $name => $value) {
            $server['HTTP_'.strtoupper(str_replace('-', '_', $name))] = $value;
        }

        return $this->call('POST', "/api/v1/webhooks/{$provider}", [], [], [], $server, $body);
    }

    public function test_forged_and_unknown_notifications_change_nothing(): void
    {
        $gift = $this->pendingGift();
        $this->mockNotify($gift, 'paid', signature: str_repeat('0', 64))->assertStatus(401);
        $this->raw('mock', '{"order_id":"'.$gift->provider_order_id.'"}')->assertStatus(401);
        $this->raw('midtrans', '{}')->assertNotFound(); // not the configured provider

        $body = '{"order_id":"JB-01J0000000000000000000000X"}';
        $this->raw('mock', $body, ['X-Mock-Signature' => app(MockProvider::class)->sign($body)])->assertNotFound();

        $this->assertSame('pending', $gift->refresh()->status);
        $this->assertSame(['created'], GiftEvent::pluck('type')->all());
    }

    public function test_duplicate_notification_is_processed_once(): void
    {
        $gift = $this->pendingGift();
        $notification = app(MockProvider::class)->simulate((string) $gift->provider_order_id, 'paid');
        foreach (range(1, 3) as $ignored) {
            $this->raw('mock', $notification['body'], ['X-Mock-Signature' => $notification['signature']])->assertOk();
        }

        $this->assertSame('paid', $gift->refresh()->status);
        $this->assertSame(1, GiftEvent::where('type', 'provider_status')->count());
        $this->assertSame(2, GiftEvent::count());
    }

    public function test_out_of_order_notifications_follow_the_fetched_status_and_allowlist(): void
    {
        $gift = $this->pendingGift();
        $this->mockNotify($gift, 'paid')->assertOk();
        // A stale "expired" arriving later: the provider (re-fetched) now says expired, but paid → expired is not allowed.
        $this->mockNotify($gift, 'expired')->assertOk();
        $this->assertSame('paid', $gift->refresh()->status);
        $this->assertSame('notification', GiftEvent::latest('id')->value('type'));

        $this->mockNotify($gift, 'refunded')->assertOk();
        $this->assertSame('refunded', $gift->refresh()->status);
        $this->mockNotify($gift, 'paid')->assertOk();
        $this->assertSame('refunded', $gift->refresh()->status, 'refunded is final');
    }

    public function test_late_settlement_after_expiry_is_accepted_but_flagged(): void
    {
        $gift = $this->pendingGift();
        $this->mockNotify($gift, 'expired')->assertOk();
        $this->assertSame('expired', $gift->refresh()->status);
        $this->mockNotify($gift, 'paid')->assertOk();
        $this->assertSame('paid', $gift->refresh()->status);
        $this->assertNotNull($gift->needs_review_at);
    }

    public function test_amount_tampering_is_never_marked_paid(): void
    {
        $gift = $this->pendingGift(100_000);
        $this->mockNotify($gift, 'paid', amount: 1_000)->assertOk();

        $gift->refresh();
        $this->assertSame('pending', $gift->status);
        $this->assertNotNull($gift->needs_review_at);
        $this->assertSame('amount_mismatch', GiftEvent::latest('id')->value('type'));
    }

    public function test_scheduler_expires_abandoned_checkouts(): void
    {
        $gift = $this->pendingGift();
        $this->travel(61)->minutes();
        $this->artisan('wedding:gifts-sync')->assertSuccessful();
        $this->assertSame('expired', $gift->refresh()->status);
    }

    public function test_midtrans_sandbox_flow_with_signature_refetch_and_checks(): void
    {
        config(['wedding.gifts.provider' => 'midtrans_sandbox', 'wedding.gifts.midtrans.server_key' => self::SB_KEY,
            'wedding.gifts.midtrans.signature_secret_key' => self::SIG_KEY, 'app.url' => 'https://undangan.test']);
        $status = ['status_code' => '201', 'transaction_status' => 'pending', 'gross_amount' => '125000.00', 'currency' => 'IDR'];
        Http::fake([
            'app.sandbox.midtrans.com/snap/v1/transactions' => Http::response(['token' => 't', 'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/t'], 201),
            'api.sandbox.midtrans.com/v2/*' => function (HttpRequest $request) use (&$status) {
                return Http::response(['order_id' => explode('/', $request->url())[4], 'transaction_id' => 'trx-1', 'payment_type' => 'qris', ...$status]);
            },
            '*' => Http::response('unexpected', 500),
        ]);

        $guest = $this->giftGuest();
        $this->startCheckout($guest, 125_000)->assertCreated()->assertJsonPath('data.checkoutUrl', 'https://app.sandbox.midtrans.com/snap/v4/redirection/t');
        $gift = Gift::sole();
        $this->assertSame(['sandbox', 'midtrans'], [$gift->environment, $gift->provider]);
        Http::assertSent(fn (HttpRequest $r) => str_contains($r->url(), '/snap/v1/transactions')
            && $r['transaction_details'] === ['order_id' => $gift->provider_order_id, 'gross_amount' => 125_000]
            && $r['callbacks']['finish'] === 'https://undangan.test/?amplop='.$gift->id
            && ! isset($r['customer_details'])
            && $r->hasHeader('Authorization', 'Basic '.base64_encode(self::SB_KEY.':')));

        $notify = function (string $code, string $gross, ?string $signature = null, string $key = self::SIG_KEY) use ($gift) {
            $body = ['order_id' => $gift->provider_order_id, 'status_code' => $code, 'gross_amount' => $gross, 'transaction_status' => 'settlement'];
            $body['signature_key'] = $signature ?? hash('sha512', $gift->provider_order_id.$code.$gross.$key);

            return $this->raw('midtrans', (string) json_encode($body));
        };

        // Forged: body claims settlement but the signature does not match.
        $notify('200', '125000.00', hash('sha512', 'forged'))->assertStatus(401);
        // Signed with the Server Key (pre-2026-10-28 scheme) while the Signature Secret Key differs: refused.
        $notify('200', '125000.00', null, self::SB_KEY)->assertStatus(401);
        // During a rotation the previous Signature Secret Key is accepted only when configured.
        $notify('200', '124999.00', null, self::SIG_KEY_OLD)->assertStatus(401);
        config(['wedding.gifts.midtrans.signature_secret_key_previous' => self::SIG_KEY_OLD]);
        $notify('200', '124999.00', null, self::SIG_KEY_OLD)->assertOk();
        $this->assertSame('pending', $gift->refresh()->status, 'a valid signature only triggers a status re-fetch');
        // Valid signature but the provider (re-fetched) still says pending: body is not trusted.
        $notify('200', '125000.00')->assertOk();
        $this->assertSame('pending', $gift->refresh()->status);

        $status = ['status_code' => '200', 'transaction_status' => 'settlement', 'gross_amount' => '125000.00', 'currency' => 'IDR'];
        $notify('200', '125000.01')->assertOk(); // different body → new event, fetched status applied
        $gift->refresh();
        $this->assertSame(['paid', 'trx-1', 'qris'], [$gift->status, $gift->provider_transaction_id, $gift->payment_type]);
        $this->assertNull($gift->fee, 'fees are unknown, never invented');

        // Without a Signature Secret Key nothing can be verified: refused and logged as a configuration problem.
        config(['wedding.gifts.midtrans.signature_secret_key' => '', 'wedding.gifts.midtrans.signature_secret_key_previous' => '']);
        Log::spy();
        $notify('200', '125000.00', null, self::SB_KEY)->assertStatus(401);
        Log::shouldHaveReceived('warning')->withArgs(fn ($message, $context) => $message === 'gift.webhook_rejected' && $context['reason'] === 'signature_secret_key_missing');
    }

    public function test_midtrans_accepts_new_format_server_keys_but_only_talks_to_the_sandbox(): void
    {
        // Newer Server Keys have no documented "SB-Mid-server-" prefix; the sandbox hosts are what keep this test money.
        config(['wedding.gifts.provider' => 'midtrans_sandbox', 'wedding.gifts.midtrans.server_key' => 'TEST-new-format-server-key']);
        Http::fake(['app.sandbox.midtrans.com/*' => Http::response(['redirect_url' => 'https://app.sandbox.midtrans.com/x'], 201)]);
        $this->startCheckout($this->giftGuest(), 100_000)->assertCreated();
        Http::assertSent(fn (HttpRequest $r) => str_starts_with($r->url(), 'https://app.sandbox.midtrans.com/'));
        Http::assertNotSent(fn (HttpRequest $r) => str_contains($r->url(), 'app.midtrans.com') && ! str_contains($r->url(), 'sandbox'));
    }

    public function test_midtrans_refuses_non_sandbox_keys_and_mismatched_amounts(): void
    {
        config(['wedding.gifts.provider' => 'midtrans_sandbox', 'wedding.gifts.midtrans.server_key' => 'Mid-server-PRODUCTIONKEY']);
        // One fake for the rest of the test (later Http::fake stubs never override earlier ones).
        $redirect = 'https://evil.example/pay';
        Http::fake([
            'app.sandbox.midtrans.com/*' => function () use (&$redirect) {
                return Http::response(['redirect_url' => $redirect], 201);
            },
            'api.sandbox.midtrans.com/*' => fn (HttpRequest $r) => Http::response(['status_code' => '200', 'order_id' => explode('/', $r->url())[4], 'transaction_status' => 'settlement', 'gross_amount' => '1000.00', 'currency' => 'IDR']),
        ]);
        $guest = $this->giftGuest();
        $this->startCheckout($guest)->assertStatus(503)->assertJsonPath('code', 'GATEWAY_UNAVAILABLE');
        Http::assertNothingSent();
        $this->assertSame('failed', Gift::sole()->status);

        config(['wedding.gifts.midtrans.server_key' => self::SB_KEY]);
        $this->startCheckout($guest, 100_000, 'gift-key-0002')->assertStatus(503);

        $redirect = 'https://app.sandbox.midtrans.com/x';
        $id = $this->startCheckout($guest, 100_000, 'gift-key-0003')->assertCreated()->json('data.id');
        $this->asGuest($guest)->getJson("/api/v1/me/gifts/{$id}")->assertOk()->assertJsonPath('data.status', 'pending');
        $this->assertNotNull(Gift::find($id)?->needs_review_at);
    }

    public function test_admin_review_cash_and_append_only_corrections(): void
    {
        $this->approveAccount();
        $ledger = app(GiftLedger::class);
        $admin = User::factory()->create();
        $guest = $this->giftGuest();
        $this->asGuest($guest)->withHeaders(['Idempotency-Key' => 'manual-review-1', 'Accept' => 'application/json'])
            ->post('/api/v1/me/manual-gifts', ['amount' => '200000', 'anonymous' => '0'])->assertCreated();
        $claim = Gift::sole();

        $ledger->review($admin, $claim, true, 'Cocok dengan mutasi 05/12');
        $this->assertSame(['paid', $admin->id], [$claim->refresh()->status, $claim->reviewed_by]);
        $this->assertNull($claim->needs_review_at);
        $this->expectExceptionOnce(fn () => $ledger->review($admin, $claim, false, null), RuntimeException::class);

        $cash = $ledger->recordCash($admin, ['amount' => 500_000, 'senderName' => 'Keluarga Uji', 'anonymous' => false, 'receivedAt' => null, 'note' => 'Amplop meja tamu', 'guestProfileId' => null]);
        $this->assertSame(['cash', 'paid', 'live'], [$cash->source, $cash->status, $cash->environment]);

        $replacement = $ledger->correct($admin, $cash, 'Salah ketik nominal', 50_000);
        $this->assertSame('reversed', $cash->refresh()->status);
        $this->assertSame([50_000, 'paid', 'Keluarga Uji'], [$replacement?->amount, $replacement?->status, $replacement?->sender_name]);
        $this->assertSame(['replaces' => $cash->id, 'from_amount' => 500_000], GiftEvent::where('gift_id', $replacement?->id)->value('data'));
        $this->assertSame(250_000, (int) Gift::where('status', 'paid')->sum('amount'));

        $this->expectExceptionOnce(fn () => $ledger->correct($admin, $cash, 'lagi', null), RuntimeException::class);
        $gateway = $this->pendingGift();
        $this->mockNotify($gateway, 'paid');
        $this->expectExceptionOnce(fn () => $ledger->correct($admin, $gateway->refresh(), 'ubah', 1_000), RuntimeException::class);

        $event = GiftEvent::firstOrFail();
        $this->expectExceptionOnce(fn () => $event->forceFill(['reason' => 'x'])->save(), LogicException::class);
        $this->expectExceptionOnce(fn () => $event->delete(), LogicException::class);
    }

    private function expectExceptionOnce(callable $callback, string $class): void
    {
        try {
            $callback();
        } catch (\Throwable $e) {
            $this->assertInstanceOf($class, $e);

            return;
        }
        $this->fail("Expected {$class}");
    }
}
