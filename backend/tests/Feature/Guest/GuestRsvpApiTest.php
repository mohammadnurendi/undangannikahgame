<?php

namespace Tests\Feature\Guest;

use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Models\RsvpHistory;
use App\Models\WeddingSetting;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class GuestRsvpApiTest extends TestCase
{
    use RefreshDatabase;

    private function guestWithProfile(string $name = 'Tamu RSVP'): array
    {
        $guest = $this->startGuestSession();
        $guest['profileId'] = $this->createProfile($guest, $name)->json('data.id');

        return $guest;
    }

    private function saveRsvp(array $guest, array $body)
    {
        return $this->asGuest($guest)->putJson('/api/v1/me/rsvp', $body);
    }

    public function test_guest_creates_then_updates_one_rsvp_with_history_and_audit(): void
    {
        $guest = $this->guestWithProfile();

        $this->asGuest($guest)->getJson('/api/v1/me/rsvp')->assertOk()->assertJsonPath('data', null)
            ->assertJsonPath('meta.enabled', true)->assertJsonPath('meta.maxPartySize', 5);

        $this->saveRsvp($guest, ['name' => 'Keluarga Budi', 'status' => 'attending', 'partySize' => 3])->assertOk()
            ->assertJsonPath('data.status', 'attending')->assertJsonPath('data.partySize', 3);
        $this->saveRsvp($guest, ['name' => 'Keluarga Budi', 'status' => 'undecided', 'partySize' => 2])->assertOk();

        $this->assertSame(1, Rsvp::count());
        $this->assertSame(2, RsvpHistory::count());
        $this->assertSame(['guest', 'guest'], RsvpHistory::pluck('actor_type')->all());
        $this->assertSame(2, AuditLog::where('action', 'guest.rsvp_saved')->count());
        $this->asGuest($guest)->getJson('/api/v1/me/rsvp')->assertJsonPath('data.status', 'undecided')->assertJsonPath('data.partySize', 2);
    }

    public function test_retrying_the_same_answer_creates_no_duplicates(): void
    {
        $guest = $this->guestWithProfile();
        $body = ['name' => 'Siti', 'status' => 'attending', 'partySize' => 2];

        foreach (range(1, 3) as $ignored) {
            $this->saveRsvp($guest, $body)->assertOk();
        }
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'rsvp-retry-001')->putJson('/api/v1/me/rsvp', $body)->assertOk();
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'rsvp-retry-001')->putJson('/api/v1/me/rsvp', $body)->assertOk()->assertHeader('Idempotent-Replayed', 'true');

        $this->assertSame(1, Rsvp::count());
        $this->assertSame(1, RsvpHistory::count(), 'identical re-submissions add no history');
    }

    public function test_database_allows_only_one_rsvp_per_profile(): void
    {
        $guest = $this->guestWithProfile();
        $this->saveRsvp($guest, ['name' => 'A', 'status' => 'attending', 'partySize' => 1]);

        $this->expectException(UniqueConstraintViolationException::class);
        (new Rsvp)->forceFill(['guest_profile_id' => $guest['profileId'], 'respondent_name' => 'B', 'status' => 'undecided', 'party_size' => 1, 'last_updated_by' => 'guest'])->save();
    }

    public function test_not_attending_never_counts_people_and_undecided_defaults_to_one(): void
    {
        $guest = $this->guestWithProfile();

        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'not_attending', 'partySize' => 4])->assertOk()->assertJsonPath('data.partySize', 0);
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'undecided'])->assertOk()->assertJsonPath('data.partySize', 1);
    }

    public function test_party_size_respects_the_dashboard_limit(): void
    {
        $guest = $this->guestWithProfile();

        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 6])->assertUnprocessable()->assertJsonStructure(['fieldErrors' => ['partySize']]);
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending'])->assertUnprocessable()->assertJsonPath('fieldErrors.partySize', 'Isi jumlah orang yang hadir.');
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 0])->assertUnprocessable();

        WeddingSetting::where('key', 'rsvp.max_party_size')->update(['value' => json_encode(2)]);
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 3])->assertUnprocessable();
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 2])->assertOk();
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function invalidBodies(): array
    {
        return [
            'unknown status' => [['name' => 'X', 'status' => 'maybe', 'partySize' => 1]],
            'missing name' => [['status' => 'attending', 'partySize' => 1]],
            'control chars in name' => [['name' => "X\u{0000}Y", 'status' => 'attending', 'partySize' => 1]],
            'name too long' => [['name' => str_repeat('a', 61), 'status' => 'attending', 'partySize' => 1]],
            'party size not integer' => [['name' => 'X', 'status' => 'attending', 'partySize' => 'dua']],
        ];
    }

    #[DataProvider('invalidBodies')]
    public function test_invalid_rsvp_input_is_rejected(array $body): void
    {
        $guest = $this->guestWithProfile();

        $this->saveRsvp($guest, $body)->assertUnprocessable()->assertJsonPath('code', 'VALIDATION_FAILED');
        $this->assertSame(0, Rsvp::count());
    }

    public function test_each_session_only_sees_its_own_active_profile_rsvp(): void
    {
        $alice = $this->guestWithProfile('Alice');
        $this->saveRsvp($alice, ['name' => 'Alice', 'status' => 'attending', 'partySize' => 4]);
        $bob = $this->guestWithProfile('Bob');

        $this->asGuest($bob)->getJson('/api/v1/me/rsvp')->assertJsonPath('data', null);
        // There is no profile ID in the RSVP API: a guest can only ever write their own active profile.
        $this->saveRsvp($bob, ['name' => 'Bob', 'status' => 'not_attending', 'guest_profile_id' => $alice['profileId']])->assertOk();

        $this->assertSame('attending', Rsvp::where('guest_profile_id', $alice['profileId'])->value('status'));
        $this->assertSame(2, Rsvp::count());
    }

    public function test_closed_rsvp_refuses_writes_but_still_reads(): void
    {
        $guest = $this->guestWithProfile();
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 1]);
        WeddingSetting::where('key', 'rsvp.enabled')->update(['value' => json_encode(false)]);

        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'not_attending'])->assertStatus(409)->assertJsonPath('code', 'RSVP_CLOSED');
        $this->asGuest($guest)->getJson('/api/v1/me/rsvp')->assertOk()->assertJsonPath('data.status', 'attending')->assertJsonPath('meta.enabled', false);
    }

    public function test_blocked_profile_and_blocked_session_cannot_write(): void
    {
        $guest = $this->guestWithProfile();
        GuestProfile::query()->update(['blocked_at' => now()]);

        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 1])->assertForbidden()->assertJsonPath('code', 'PROFILE_BLOCKED');
        $this->asGuest($guest)->getJson('/api/v1/me')->assertForbidden();
        $this->asGuest($guest)->postJson("/api/v1/profiles/{$guest['profileId']}/select")->assertForbidden();

        GuestProfile::query()->update(['blocked_at' => null]);
        BrowserSession::query()->update(['blocked_at' => now()]);
        $this->saveRsvp($guest, ['name' => 'X', 'status' => 'attending', 'partySize' => 1])->assertForbidden()->assertJsonPath('code', 'SESSION_BLOCKED');
        $this->assertSame(0, Rsvp::count());
    }

    public function test_saving_an_rsvp_does_not_change_the_profile(): void
    {
        $guest = $this->guestWithProfile('Nama Profil');

        $this->saveRsvp($guest, ['name' => 'Nama Lain Di RSVP', 'status' => 'attending', 'partySize' => 1])->assertOk();

        $this->assertSame('Nama Profil', GuestProfile::find($guest['profileId'])->display_name);
        $this->assertSame(1, GuestProfile::count());
    }

    public function test_rsvp_requires_a_guest_session_and_csrf(): void
    {
        $this->putJson('/api/v1/me/rsvp', ['name' => 'X', 'status' => 'attending', 'partySize' => 1])->assertUnauthorized();
        $guest = $this->guestWithProfile();
        $this->withUnencryptedCookie('jb_guest', $guest['token'])->withHeader('X-CSRF-Token', 'salah')
            ->putJson('/api/v1/me/rsvp', ['name' => 'X', 'status' => 'attending', 'partySize' => 1])->assertStatus(419);
    }
}
