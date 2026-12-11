<?php

namespace Tests\Feature\Gift;

use App\Models\AuditLog;
use App\Models\Gift;
use App\Models\GiftEvent;
use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GuestGiftApiTest extends TestCase
{
    use GiftTestHelpers, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
        config(['wedding.gifts.provider' => 'mock']);
    }

    public function test_methods_open_only_when_configured_and_switched_on(): void
    {
        $guest = $this->giftGuest();
        config(['wedding.gifts.provider' => 'none']);
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertOk()
            ->assertJsonPath('data.enabled', true)->assertJsonPath('data.gateway.enabled', false)
            ->assertJsonPath('data.manual.enabled', false)->assertJsonPath('data.manual.account', null);

        config(['wedding.gifts.provider' => 'mock']);
        $this->approveAccount();
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertOk()
            ->assertJsonPath('data.gateway.enabled', true)->assertJsonPath('data.gateway.environment', 'mock')
            ->assertJsonPath('data.manual.enabled', true)->assertJsonPath('data.manual.account.accountNumber', '1234567890')
            ->assertJsonPath('data.presets', [50_000, 100_000, 200_000, 500_000]);

        $this->giftSetting('gifts.gateway_enabled', false);
        $this->startCheckout($guest)->assertStatus(409)->assertJsonPath('code', 'GIFT_METHOD_CLOSED');
        $this->giftSetting('gifts.gateway_enabled', true);
        $this->giftSetting('gifts.enabled', false);
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.gateway.enabled', false)->assertJsonPath('data.manual.enabled', false);
        $this->startCheckout($guest)->assertStatus(409);
        $this->assertSame(0, Gift::count());
    }

    public function test_static_qris_shows_only_when_named_uploaded_and_gifts_open(): void
    {
        Storage::fake('local');
        config(['wedding.gifts.qris.name' => '']);
        $guest = $this->giftGuest();
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.qris', ['enabled' => false]);
        $this->asGuest($guest)->get('/api/v1/me/gifts/qris')->assertNotFound();

        Storage::disk('local')->put('gift/qris.jpg', 'jpeg-bytes');
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.qris.enabled', false); // no recipient name yet

        config(['wedding.gifts.qris.name' => 'Penerima Uji']);
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.qris', [
            'enabled' => true, 'name' => 'Penerima Uji', 'imageUrl' => '/api/v1/me/gifts/qris',
        ]);
        $image = $this->asGuest($guest)->get('/api/v1/me/gifts/qris')->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame('jpeg-bytes', $image->streamedContent());

        $this->giftSetting('gifts.enabled', false);
        $this->asGuest($guest)->get('/api/v1/me/gifts/qris')->assertNotFound();
        $this->assertSame(0, Gift::count());

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $this->unencryptedCookies = [];
        $this->getJson('/api/v1/me/gifts/qris')->assertUnauthorized();
    }

    public function test_checkout_is_created_by_the_server_and_retries_are_idempotent(): void
    {
        $guest = $this->giftGuest();
        $first = $this->startCheckout($guest, 150_000)->assertCreated()
            ->assertJsonPath('data.status', 'pending')->assertJsonPath('data.amount', 150_000)->assertJsonPath('data.testMode', true);
        $this->assertMatchesRegularExpression('#^/mock-checkout/JB-[0-9A-Z]{26}$#', $first->json('data.checkoutUrl'));

        $this->startCheckout($guest, 150_000)->assertOk()->assertJsonPath('data.id', $first->json('data.id'));
        $this->startCheckout($guest, 200_000)->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->asGuest($guest)->postJson('/api/v1/me/gifts', ['amount' => 100_000, 'anonymous' => false])
            ->assertStatus(422)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REQUIRED');

        $gift = Gift::sole();
        $this->assertSame(['gateway', 'mock', 'mock', 'pending'], [$gift->source, $gift->environment, $gift->provider, $gift->status]);
        $this->assertSame(1, AuditLog::where('action', 'guest.gift_checkout_created')->count());
    }

    public function test_amount_is_validated_against_compiled_limits(): void
    {
        $guest = $this->giftGuest();
        $this->startCheckout($guest, 999, 'gift-key-low')->assertStatus(422)->assertJsonPath('fieldErrors.amount', 'Nominal harus antara Rp1.000 dan Rp10.000.000.');
        $this->startCheckout($guest, 10_000_001, 'gift-key-high')->assertStatus(422);
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'gift-key-frac')->postJson('/api/v1/me/gifts', ['amount' => 1500.5, 'anonymous' => false])->assertStatus(422);
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'gift-key-neg')->postJson('/api/v1/me/gifts', ['amount' => -5000, 'anonymous' => false])->assertStatus(422);
        $this->assertSame(0, Gift::count());
    }

    public function test_returning_from_checkout_never_marks_paid_without_the_provider(): void
    {
        $guest = $this->giftGuest();
        $id = $this->startCheckout($guest)->json('data.id');

        // The finish redirect only carries the id; the provider still says pending.
        $this->asGuest($guest)->getJson("/api/v1/me/gifts/{$id}?status=paid&transaction_status=settlement")->assertOk()->assertJsonPath('data.status', 'pending');

        $this->mockNotify(Gift::sole(), 'paid')->assertOk();
        $this->asGuest($guest)->getJson("/api/v1/me/gifts/{$id}")->assertOk()->assertJsonPath('data.status', 'paid')->assertJsonPath('data.checkoutUrl', null);

        $other = $this->giftGuest('Tamu Lain');
        $this->asGuest($other)->getJson("/api/v1/me/gifts/{$id}")->assertNotFound();
    }

    public function test_mock_checkout_page_is_labelled_and_goes_through_the_webhook_path(): void
    {
        $guest = $this->giftGuest();
        $url = $this->startCheckout($guest, 250_000)->json('data.checkoutUrl');
        $this->get($url)->assertOk()->assertSee('MODE UJI')->assertSee('Rp250.000');

        $gift = Gift::sole();
        $this->post($url, ['status' => 'paid'])->assertRedirect('/?amplop='.$gift->id);
        $this->assertSame('paid', $gift->refresh()->status);
        $this->assertNotNull($gift->paid_at);
        $this->assertSame(['created', 'provider_status'], GiftEvent::orderBy('id')->pluck('type')->all());

        config(['wedding.gifts.provider' => 'none']);
        $this->get($url)->assertNotFound();
    }

    public function test_manual_claim_needs_an_approved_account_and_stays_pending_with_private_proof(): void
    {
        $guest = $this->giftGuest();
        $claim = fn (array $extra = [], string $key = 'manual-key-001') => $this->asGuest($guest)
            ->withHeaders(['Idempotency-Key' => $key, 'Accept' => 'application/json'])
            ->post('/api/v1/me/manual-gifts', ['amount' => '300000', 'anonymous' => '0', 'senderName' => "  Budi\u{200B} Santoso ", 'reference' => 'TRF 123', ...$extra]);

        $claim()->assertStatus(409)->assertJsonPath('code', 'GIFT_METHOD_CLOSED');
        $this->approveAccount();

        $response = $claim(['proof' => $this->proof(base64_decode(self::PNG), '../../x.php', 'text/html'), 'transferredAt' => now()->subHour()->toIso8601String()])
            ->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.source', 'manual')->assertJsonPath('data.testMode', false);
        $gift = Gift::sole();
        $this->assertSame('Budi Santoso', $gift->sender_name);
        $this->assertNotNull($gift->needs_review_at);
        $this->assertMatchesRegularExpression('#^gift-proofs/[A-Za-z0-9]{40}\.png$#', (string) $gift->proof_key);
        Storage::disk(config('wedding.memories.disk'))->assertExists((string) $gift->proof_key);

        // Lost response → retry with the same key: the same claim, no second file.
        $claim(['proof' => $this->proof(base64_decode(self::PNG))])->assertOk()->assertJsonPath('data.id', $response->json('data.id'));
        $this->assertCount(1, Storage::disk(config('wedding.memories.disk'))->allFiles('gift-proofs'));
        $this->assertSame(1, Gift::count());
    }

    public function test_manual_claim_rejects_fake_images_and_oversized_proofs_without_keeping_files(): void
    {
        $guest = $this->giftGuest();
        $this->approveAccount();
        $claim = fn (array $extra, string $key) => $this->asGuest($guest)->withHeaders(['Idempotency-Key' => $key, 'Accept' => 'application/json'])
            ->post('/api/v1/me/manual-gifts', ['amount' => '50000', 'anonymous' => '1', ...$extra]);

        $claim(['proof' => $this->proof('<?php echo 1;', 'bukti.png')], 'manual-key-php')->assertStatus(422)->assertJsonPath('fieldErrors.proof', 'Bukti transfer harus gambar JPG, PNG, atau WebP.');
        config(['wedding.gifts.proof.max_bytes' => 10]);
        $claim(['proof' => $this->proof(base64_decode(self::PNG))], 'manual-key-big')->assertStatus(413)->assertJsonPath('code', 'PROOF_TOO_LARGE');
        $claim(['amount' => '100000001'], 'manual-key-max')->assertStatus(422);
        $claim(['transferredAt' => now()->addDay()->toIso8601String()], 'manual-key-future')->assertStatus(422);

        $this->assertSame(0, Gift::count());
        $this->assertSame([], Storage::disk(config('wedding.memories.disk'))->allFiles('gift-proofs'));
    }

    public function test_blocked_profile_and_missing_session_cannot_create_gifts(): void
    {
        $guest = $this->giftGuest();
        GuestProfile::whereKey($guest['profileId'])->update(['blocked_at' => now()]);
        $this->startCheckout($guest)->assertStatus(403)->assertJsonPath('code', 'PROFILE_BLOCKED');

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $this->unencryptedCookies = [];
        $this->postJson('/api/v1/me/gifts', ['amount' => 100_000, 'anonymous' => false])->assertStatus(401);
        $this->assertSame(0, Gift::count());
    }
}
