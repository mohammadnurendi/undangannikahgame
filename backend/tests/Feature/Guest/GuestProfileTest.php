<?php

namespace Tests\Feature\Guest;

use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class GuestProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_is_created_normalised_selected_and_audited(): void
    {
        $guest = $this->startGuestSession();

        $response = $this->createProfile($guest, "  Siti \t  Aminah  ", 'female')->assertCreated();

        $response->assertJsonPath('data.displayName', 'Siti Aminah')->assertJsonPath('data.avatar', 'female');
        $this->assertSame($response->json('data.id'), BrowserSession::sole()->active_profile_id);
        $this->assertSame(1, AuditLog::where('action', 'guest.profile_created')->count());
        $this->asGuest($guest)->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.displayName', 'Siti Aminah');
    }

    public function test_fourth_profile_in_the_same_browser_session_is_refused(): void
    {
        $guest = $this->startGuestSession();
        foreach (['Ayah', 'Ibu', 'Adik'] as $name) {
            $this->createProfile($guest, $name)->assertCreated();
        }

        $this->createProfile($guest, 'Kakak')->assertStatus(409)->assertJsonPath('code', 'PROFILE_LIMIT_REACHED');

        $this->assertSame(3, GuestProfile::count());
        $this->assertSame(3, BrowserSession::sole()->profiles_created);
        $this->asGuest($guest)->postJson('/api/v1/session')->assertJsonPath('data.remainingProfiles', 0);
    }

    public function test_guest_can_switch_back_to_an_existing_profile(): void
    {
        $guest = $this->startGuestSession();
        $first = $this->createProfile($guest, 'Pertama')->json('data.id');
        $this->createProfile($guest, 'Kedua')->assertCreated();

        $this->asGuest($guest)->postJson("/api/v1/profiles/{$first}/select")->assertOk()->assertJsonPath('data.id', $first);

        $this->asGuest($guest)->getJson('/api/v1/me')->assertJsonPath('data.displayName', 'Pertama');
    }

    public function test_profiles_of_another_session_are_invisible_and_cannot_be_selected(): void
    {
        $victim = $this->startGuestSession();
        $victimProfile = $this->createProfile($victim, 'Korban')->json('data.id');
        $attacker = $this->startGuestSession();
        $this->createProfile($attacker, 'Penyerang')->assertCreated();

        $this->asGuest($attacker)->getJson('/api/v1/profiles')->assertOk()->assertJsonCount(1, 'data')->assertJsonMissing(['displayName' => 'Korban']);
        $this->asGuest($attacker)->postJson("/api/v1/profiles/{$victimProfile}/select")->assertNotFound()->assertJsonPath('code', 'NOT_FOUND');
        $this->asGuest($attacker)->getJson('/api/v1/me')->assertJsonPath('data.displayName', 'Penyerang');
        $this->asGuest($attacker)->postJson('/api/v1/profiles/not-a-valid-id/select')->assertNotFound();

        $this->assertSame('Korban', GuestProfile::find($victimProfile)->display_name);
    }

    public function test_me_updates_only_the_callers_active_profile(): void
    {
        $guest = $this->startGuestSession();
        $this->createProfile($guest, 'Lama', 'male');
        $other = $this->startGuestSession();
        $otherId = $this->createProfile($other, 'Orang Lain')->json('data.id');

        $this->asGuest($guest)->patchJson('/api/v1/me', ['displayName' => 'Baru', 'id' => $otherId])->assertOk()->assertJsonPath('data.displayName', 'Baru');

        $this->assertSame('Orang Lain', GuestProfile::find($otherId)->display_name);
    }

    public function test_me_requires_a_selected_profile(): void
    {
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->getJson('/api/v1/me')->assertStatus(409)->assertJsonPath('code', 'NO_PROFILE_SELECTED');
    }

    /** @return array<string, array{mixed, mixed, string}> */
    public static function invalidProfiles(): array
    {
        return [
            'empty name' => ['', 'male', 'displayName'],
            'only spaces' => ['    ', 'male', 'displayName'],
            'too long' => [str_repeat('a', 61), 'male', 'displayName'],
            'control character' => ["Budi\u{0007}", 'male', 'displayName'],
            'zero-width format char' => ["Bu\u{200B}di", 'male', 'displayName'],
            'name not a string' => [['x'], 'male', 'displayName'],
            'unknown avatar' => ['Budi', 'robot', 'avatar'],
            'missing avatar' => ['Budi', null, 'avatar'],
        ];
    }

    #[DataProvider('invalidProfiles')]
    public function test_invalid_profile_input_is_rejected_with_field_errors(mixed $name, mixed $avatar, string $field): void
    {
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->postJson('/api/v1/profiles', array_filter(['displayName' => $name, 'avatar' => $avatar], fn ($v) => $v !== null))
            ->assertUnprocessable()
            ->assertJsonPath('code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['code', 'message', 'requestId', 'fieldErrors' => [$field]]);

        $this->assertSame(0, GuestProfile::count());
    }

    public function test_html_in_names_is_stored_as_plain_text_not_rejected(): void
    {
        $guest = $this->startGuestSession();

        // Output encoding (textContent / React) makes this inert; we keep the guest's text as typed.
        $this->createProfile($guest, '<b>Tante</b> & Om')->assertCreated()->assertJsonPath('data.displayName', '<b>Tante</b> & Om');
    }

    public function test_guest_endpoints_require_the_guest_cookie(): void
    {
        $this->getJson('/api/v1/profiles')->assertUnauthorized()->assertJsonPath('code', 'GUEST_SESSION_REQUIRED');
        $this->postJson('/api/v1/profiles', ['displayName' => 'X', 'avatar' => 'male'])->assertUnauthorized();
    }

    public function test_an_admin_login_does_not_grant_guest_access(): void
    {
        $this->actingAsAdmin(User::factory()->withTwoFactor()->create());

        $this->getJson('/api/v1/me')->assertUnauthorized();
    }
}
