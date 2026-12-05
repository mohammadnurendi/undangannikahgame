<?php

namespace Tests\Feature\Gift;

use App\Gift\MockProvider;
use App\Models\Gift;
use App\Models\RecipientAccountChange;
use App\Models\User;
use App\Models\WeddingSetting;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;

/** Shared setup for gift tests: guests, approved recipient account, mock notifications. */
trait GiftTestHelpers
{
    /** 1×1 PNG. */
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    /** @return array<string, mixed> */
    private function giftGuest(string $name = 'Tamu Amplop'): array
    {
        $guest = $this->startGuestSession();
        $guest['profileId'] = $this->createProfile($guest, $name)->json('data.id');

        return $guest;
    }

    private function approveAccount(string $number = '1234567890'): RecipientAccountChange
    {
        $owner = User::factory()->create();

        return tap((new RecipientAccountChange)->forceFill([
            'bank_name' => 'Bank Uji', 'account_number' => $number, 'account_holder' => 'Rifqi Uji',
            'status' => 'approved', 'proposed_by' => $owner->id, 'decided_by' => $owner->id, 'decided_at' => now(),
        ]))->save();
    }

    private function giftSetting(string $key, mixed $value): void
    {
        WeddingSetting::updateOrCreate(['key' => $key], ['value' => $value]);
    }

    private function startCheckout(array $guest, int $amount = 100_000, string $key = 'gift-key-0001', bool $anonymous = false): TestResponse
    {
        return $this->asGuest($guest)->withHeader('Idempotency-Key', $key)
            ->postJson('/api/v1/me/gifts', ['amount' => $amount, 'anonymous' => $anonymous]);
    }

    /** The fake provider changes state and sends its signed notification to the real webhook route. */
    private function mockNotify(Gift $gift, string $status, ?int $amount = null, ?string $signature = null): TestResponse
    {
        $notification = app(MockProvider::class)->simulate((string) $gift->provider_order_id, $status, $amount);
        $this->flushHeaders();

        return $this->call('POST', '/api/v1/webhooks/mock', [], [], [], [
            'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_MOCK_SIGNATURE' => $signature ?? $notification['signature'],
        ], $notification['body']);
    }

    private function proof(string $bytes, string $clientName = 'bukti.png', string $clientMime = 'image/png'): UploadedFile
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'jbproof');
        file_put_contents($path, $bytes);

        return new UploadedFile($path, $clientName, $clientMime, null, true);
    }
}
