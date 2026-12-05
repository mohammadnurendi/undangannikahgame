<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Models\WeddingSetting;
use App\Support\WeddingSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class WeddingSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const VALID = ['guest.max_profiles' => 3, 'rsvp.max_party_size' => 5, 'rsvp.enabled' => true, 'event.expected_guests' => 2000,
        'memories.enabled' => true, 'memories.text_enabled' => true, 'memories.audio_enabled' => true, 'memories.video_enabled' => true,
        'memories.text_max_chars' => 500, 'memories.storage_limit_mb' => 5120,
        'gifts.enabled' => true, 'gifts.gateway_enabled' => true, 'gifts.manual_enabled' => true];

    private function save(array $values)
    {
        return $this->put('/admin/wedding-settings', Arr::undot($values));
    }

    public function test_defaults_are_seeded_and_shown_with_impact_data(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('A', 'attending', 4);

        $this->get('/admin/wedding-settings')->assertOk()->assertInertia(fn ($page) => $page->component('wedding-settings')
            ->where('settings', self::VALID)
            ->where('limits', fn ($limits) => $limits['rsvp.max_party_size']['max'] === 20 && $limits['guest.max_profiles']['max'] === 3)
            ->where('impact.partySizes.4', 1));
    }

    public function test_valid_update_is_saved_and_audited_with_old_and_new_values(): void
    {
        $admin = $this->actingAsAdmin();

        $this->save([...self::VALID, 'rsvp.max_party_size' => 8, 'rsvp.enabled' => false])->assertSessionHasNoErrors();

        $this->assertSame(8, WeddingSettings::get('rsvp.max_party_size'));
        $this->assertFalse(WeddingSettings::get('rsvp.enabled'));
        $log = AuditLog::where('action', 'admin.settings_updated')->sole();
        $this->assertSame((string) $admin->id, $log->actor_id);
        $this->assertSame(['from' => 5, 'to' => 8], $log->metadata['changes']['rsvp.max_party_size']);
        $this->assertSame(['from' => true, 'to' => false], $log->metadata['changes']['rsvp.enabled']);
        $this->assertSame($admin->id, WeddingSetting::where('key', 'rsvp.max_party_size')->value('updated_by'));
    }

    /** @return array<string, array{array<string, mixed>, string}> */
    public static function invalid(): array
    {
        return [
            'profiles above compiled ceiling 3' => [['guest.max_profiles' => 4], 'guest.max_profiles'],
            'profiles zero' => [['guest.max_profiles' => 0], 'guest.max_profiles'],
            'party size above 20' => [['rsvp.max_party_size' => 21], 'rsvp.max_party_size'],
            'party size text' => [['rsvp.max_party_size' => 'lima'], 'rsvp.max_party_size'],
            'expected guests too large' => [['event.expected_guests' => 100000], 'event.expected_guests'],
            'enabled not boolean' => [['rsvp.enabled' => 'mungkin'], 'rsvp.enabled'],
            'gift switch not boolean' => [['gifts.gateway_enabled' => 'live'], 'gifts.gateway_enabled'],
        ];
    }

    public function test_every_setting_including_gift_switches_is_required(): void
    {
        $this->actingAsAdmin();
        $without = array_diff_key(self::VALID, array_flip(['gifts.enabled', 'gifts.gateway_enabled', 'gifts.manual_enabled']));

        $this->save($without)->assertSessionHasErrors(['gifts.enabled', 'gifts.gateway_enabled', 'gifts.manual_enabled']);
        $this->assertSame(0, AuditLog::where('action', 'admin.settings_updated')->count());
    }

    #[DataProvider('invalid')]
    public function test_out_of_range_values_are_rejected(array $override, string $field): void
    {
        $this->actingAsAdmin();

        $this->save([...self::VALID, ...$override])->assertSessionHasErrors($field);
        $this->assertSame(0, AuditLog::where('action', 'admin.settings_updated')->count());
    }

    public function test_lowering_a_limit_never_changes_stored_rsvps_or_profiles(): void
    {
        $this->actingAsAdmin();
        $big = $this->seedGuest('Rombongan', 'attending', 5);

        $this->save([...self::VALID, 'rsvp.max_party_size' => 2, 'guest.max_profiles' => 1])->assertSessionHasNoErrors();

        $this->assertSame(5, Rsvp::where('guest_profile_id', $big->id)->value('party_size'));
        $this->assertSame(1, GuestProfile::count());
    }

    public function test_guest_api_follows_the_new_limits(): void
    {
        WeddingSetting::where('key', 'guest.max_profiles')->update(['value' => json_encode(1)]);
        $guest = $this->startGuestSession();
        $this->createProfile($guest, 'Satu')->assertCreated();

        $this->createProfile($guest, 'Dua')->assertStatus(409)->assertJsonPath('code', 'PROFILE_LIMIT_REACHED');
        $this->asGuest($guest)->postJson('/api/v1/session')->assertJsonPath('data.maxProfiles', 1)->assertJsonPath('data.remainingProfiles', 0);
    }

    public function test_tampered_database_values_are_clamped_to_compiled_ceilings(): void
    {
        WeddingSetting::where('key', 'guest.max_profiles')->update(['value' => json_encode(50)]);
        WeddingSetting::where('key', 'rsvp.max_party_size')->update(['value' => json_encode(-3)]);

        $this->assertSame(3, WeddingSettings::get('guest.max_profiles'));
        $this->assertSame(1, WeddingSettings::get('rsvp.max_party_size'));
    }

    public function test_settings_require_an_admin(): void
    {
        $this->get('/admin/wedding-settings')->assertRedirect('/admin/login');
        $this->save(self::VALID)->assertRedirect('/admin/login');
    }
}
