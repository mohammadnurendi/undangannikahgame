<?php

namespace Tests\Feature\Guest;

use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\IdempotencyKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class IdempotencyTest extends TestCase
{
    use RefreshDatabase;

    private function submit(array $guest, string $key, array $body)
    {
        return $this->asGuest($guest)->withHeader('Idempotency-Key', $key)->postJson('/api/v1/profiles', $body);
    }

    public function test_retry_with_the_same_key_replays_the_response_and_consumes_quota_once(): void
    {
        $guest = $this->startGuestSession();
        $body = ['displayName' => 'Paman', 'avatar' => 'male'];

        $first = $this->submit($guest, 'retry-key-0001', $body)->assertCreated();
        $second = $this->submit($guest, 'retry-key-0001', $body)->assertCreated();

        $second->assertHeader('Idempotent-Replayed', 'true');
        $this->assertSame($first->json('data.id'), $second->json('data.id'));
        $this->assertSame(1, GuestProfile::count());
        $this->assertSame(1, BrowserSession::sole()->profiles_created);
    }

    public function test_reusing_a_key_for_a_different_body_is_a_conflict(): void
    {
        $guest = $this->startGuestSession();
        $this->submit($guest, 'retry-key-0002', ['displayName' => 'A', 'avatar' => 'male'])->assertCreated();

        $this->submit($guest, 'retry-key-0002', ['displayName' => 'B', 'avatar' => 'male'])
            ->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(1, GuestProfile::count());
    }

    public function test_a_failed_attempt_does_not_store_the_key(): void
    {
        $guest = $this->startGuestSession();

        $this->submit($guest, 'retry-key-0003', ['displayName' => '', 'avatar' => 'male'])->assertUnprocessable();
        $this->assertSame(0, IdempotencyKey::count());

        // The corrected retry may reuse the key because nothing was committed.
        $this->submit($guest, 'retry-key-0003', ['displayName' => 'Diperbaiki', 'avatar' => 'male'])->assertCreated();
        $this->assertSame(1, BrowserSession::sole()->profiles_created);
    }

    public function test_keys_are_scoped_per_guest_session(): void
    {
        $a = $this->startGuestSession();
        $b = $this->startGuestSession();
        $body = ['displayName' => 'Sama', 'avatar' => 'female'];

        $idA = $this->submit($a, 'shared-key-01', $body)->json('data.id');
        $idB = $this->submit($b, 'shared-key-01', $body)->assertCreated()->json('data.id');

        $this->assertNotSame($idA, $idB);
    }

    public function test_malformed_key_is_rejected(): void
    {
        $guest = $this->startGuestSession();

        $this->submit($guest, 'bad key!', ['displayName' => 'X', 'avatar' => 'male'])->assertUnprocessable()->assertJsonPath('code', 'IDEMPOTENCY_KEY_INVALID');
    }

    public function test_expired_keys_are_pruned_by_the_scheduler_command(): void
    {
        $guest = $this->startGuestSession();
        $this->submit($guest, 'old-key-0001', ['displayName' => 'X', 'avatar' => 'male']);
        $this->travel(25)->hours();

        Artisan::call('model:prune', ['--model' => [IdempotencyKey::class]]);

        $this->assertSame(0, IdempotencyKey::count());
        $this->assertSame(1, GuestProfile::count(), 'pruning keys never touches guest data');
    }
}
