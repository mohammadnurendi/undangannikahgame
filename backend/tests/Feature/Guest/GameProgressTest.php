<?php

namespace Tests\Feature\Guest;

use App\Guest\GameProgress;
use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Models\RsvpHistory;
use App\Models\WeddingSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class GameProgressTest extends TestCase
{
    use RefreshDatabase;

    private const RSVP = ['name' => 'Tamu Jalan', 'status' => 'attending', 'partySize' => 2];

    /** @return array<string, mixed> */
    private function guest(string $name = 'Tamu Jalan'): array
    {
        $guest = $this->startGuestSession();
        $guest['profileId'] = $this->createProfile($guest, $name)->json('data.id');

        return $guest;
    }

    private function visit(array $guest, string $station)
    {
        return $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => $station]);
    }

    /** RSVP + every station up to (and including) $until. */
    private function walk(array $guest, string $until): void
    {
        $this->asGuest($guest)->putJson('/api/v1/me/rsvp', self::RSVP)->assertOk();
        foreach (GameProgress::STATIONS as $station) {
            $this->visit($guest, $station)->assertOk();
            if ($station === $until) {
                return;
            }
        }
    }

    public function test_new_profile_starts_with_empty_progress_and_profile_payload_carries_it(): void
    {
        $guest = $this->guest();

        $this->asGuest($guest)->getJson('/api/v1/me/progress')->assertOk()
            ->assertExactJson(['data' => ['run' => 1, 'visited' => [], 'completed' => false, 'introSeen' => false]]);
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertJsonPath('data.0.progress.visited', []);
    }

    public function test_stations_open_strictly_in_order(): void
    {
        $guest = $this->guest();

        $this->visit($guest, 'gallery')->assertStatus(409)->assertJsonPath('code', 'STATION_LOCKED');
        $this->visit($guest, 'couple')->assertStatus(409)->assertJsonPath('code', 'STATION_LOCKED');
        $this->assertSame(0, DB::table('station_visits')->count());
    }

    public function test_guest_book_needs_a_stored_rsvp(): void
    {
        $guest = $this->guest();

        $this->visit($guest, 'rsvp')->assertStatus(409)->assertJsonPath('code', 'RSVP_REQUIRED');
        $this->asGuest($guest)->putJson('/api/v1/me/rsvp', self::RSVP)->assertOk();
        $this->visit($guest, 'rsvp')->assertOk()->assertJsonPath('data.visited', ['rsvp']);
    }

    public function test_closed_rsvp_lets_the_guest_continue_without_answering(): void
    {
        WeddingSetting::where('key', 'rsvp.enabled')->update(['value' => json_encode(false)]);
        $guest = $this->guest();

        $this->visit($guest, 'rsvp')->assertOk()->assertJsonPath('data.visited', ['rsvp']);
        $this->visit($guest, 'gallery')->assertOk();
        $this->assertSame(0, Rsvp::count());
    }

    public function test_full_journey_completes_without_gift_or_memories_and_is_audited_once(): void
    {
        $guest = $this->guest();
        $this->walk($guest, 'couple');

        $profile = GuestProfile::findOrFail($guest['profileId']);
        $this->assertSame(6, $profile->stations_visited);
        $this->assertNotNull($profile->game_started_at);
        $this->assertNotNull($profile->game_completed_at);
        $this->assertSame(6, DB::table('station_visits')->where('guest_profile_id', $profile->id)->count());
        $this->assertSame(1, AuditLog::where('action', 'guest.game_completed')->count());

        // Afterwards every station can be revisited; nothing more is written.
        foreach (GameProgress::STATIONS as $station) {
            $this->visit($guest, $station)->assertOk()->assertJsonPath('data.completed', true);
        }
        $this->assertSame(6, DB::table('station_visits')->count());
        $this->assertSame(1, AuditLog::where('action', 'guest.game_completed')->count());
    }

    public function test_repeated_visit_is_idempotent(): void
    {
        $guest = $this->guest();
        $this->walk($guest, 'gallery');

        foreach (range(1, 3) as $ignored) {
            $this->visit($guest, 'gallery')->assertOk()->assertJsonPath('data.visited', ['rsvp', 'gallery']);
        }
        $this->assertSame(2, DB::table('station_visits')->count());
    }

    public function test_unknown_or_missing_station_is_rejected(): void
    {
        $guest = $this->guest();

        $this->visit($guest, 'pelaminan')->assertStatus(422)->assertJsonPath('fieldErrors.station', 'Pos tidak dikenal.');
        $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => ['rsvp']])->assertStatus(422);
        $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', [])->assertStatus(422);
    }

    public function test_replay_resets_only_progress_and_double_replay_starts_one_run(): void
    {
        $guest = $this->guest();
        $this->walk($guest, 'couple');
        $completedAt = GuestProfile::findOrFail($guest['profileId'])->game_completed_at;

        $this->asGuest($guest)->postJson('/api/v1/me/replay')->assertOk()
            ->assertJsonPath('data.run', 2)->assertJsonPath('data.visited', [])->assertJsonPath('data.completed', false);
        $this->asGuest($guest)->postJson('/api/v1/me/replay')->assertOk()->assertJsonPath('data.run', 2);

        $profile = GuestProfile::findOrFail($guest['profileId']);
        $this->assertSame(2, $profile->game_run);
        $this->assertEquals($completedAt, $profile->game_completed_at);
        $this->assertSame(1, Rsvp::count());
        $this->assertSame(1, RsvpHistory::count());
        $this->assertSame(6, DB::table('station_visits')->count(), 'earlier runs are kept');
        $this->assertSame(1, AuditLog::where('action', 'guest.game_replayed')->count());
        $this->asGuest($guest)->getJson('/api/v1/me/rsvp')->assertJsonPath('data.name', 'Tamu Jalan');

        // The new run starts at Buku Tamu again; the stored RSVP is enough to pass it.
        $this->visit($guest, 'gallery')->assertStatus(409);
        $this->visit($guest, 'rsvp')->assertOk()->assertJsonPath('data.run', 2)->assertJsonPath('data.visited', ['rsvp']);
    }

    public function test_visit_queued_before_replay_never_lands_in_the_new_run(): void
    {
        $guest = $this->guest();
        $this->walk($guest, 'gallery');
        $this->asGuest($guest)->postJson('/api/v1/me/replay')->assertOk()->assertJsonPath('data.run', 2);

        // An old queued visit (run 1) arrives late: refused, nothing written to run 2.
        $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => 'rsvp', 'run' => 1])
            ->assertStatus(409)->assertJsonPath('code', 'STALE_RUN');
        $this->assertSame(0, DB::table('station_visits')->where('game_run', 2)->count());
        $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => 'rsvp', 'run' => 2])->assertOk()->assertJsonPath('data.visited', ['rsvp']);
    }

    public function test_intro_is_marked_seen_once(): void
    {
        $guest = $this->guest();

        $this->asGuest($guest)->postJson('/api/v1/me/progress/intro')->assertOk()->assertJsonPath('data.introSeen', true);
        $first = GuestProfile::findOrFail($guest['profileId'])->intro_seen_at;
        $this->travel(5)->minutes();
        $this->asGuest($guest)->postJson('/api/v1/me/progress/intro')->assertOk();
        $this->assertEquals($first, GuestProfile::findOrFail($guest['profileId'])->intro_seen_at);
    }

    public function test_progress_belongs_to_each_profile_of_the_session(): void
    {
        $guest = $this->guest('Ayah');
        $this->walk($guest, 'event');
        $second = $this->createProfile($guest, 'Ibu')->json('data.id');

        $this->asGuest($guest)->getJson('/api/v1/me/progress')->assertJsonPath('data.visited', []);
        $this->asGuest($guest)->postJson("/api/v1/profiles/{$guest['profileId']}/select")->assertOk()
            ->assertJsonPath('data.progress.visited', ['rsvp', 'gallery', 'event']);
        $this->assertSame(0, GuestProfile::findOrFail($second)->stations_visited);
    }

    public function test_writes_for_a_profile_switched_in_another_tab_are_refused(): void
    {
        $guest = $this->guest('Ayah');
        $this->createProfile($guest, 'Ibu'); // becomes the session's active profile

        $this->asGuest($guest)->withHeader('X-Guest-Profile', $guest['profileId'])
            ->postJson('/api/v1/me/progress/visit', ['station' => 'rsvp'])->assertStatus(409)->assertJsonPath('code', 'PROFILE_CHANGED');
        $this->asGuest($guest)->withHeader('X-Guest-Profile', $guest['profileId'])
            ->putJson('/api/v1/me/rsvp', self::RSVP)->assertStatus(409)->assertJsonPath('code', 'PROFILE_CHANGED');
        $this->assertSame(0, Rsvp::count());
    }

    public function test_other_sessions_cannot_reach_progress(): void
    {
        $owner = $this->guest('Pemilik');
        $this->walk($owner, 'gallery');
        $stranger = $this->guest('Orang Lain');

        $this->asGuest($stranger)->postJson("/api/v1/profiles/{$owner['profileId']}/select")->assertNotFound();
        $this->asGuest($stranger)->withHeader('X-Guest-Profile', $owner['profileId'])->getJson('/api/v1/me/progress')->assertStatus(409);
        $this->asGuest($stranger)->getJson('/api/v1/me/progress')->assertJsonPath('data.visited', []);
        $this->assertSame(2, GuestProfile::findOrFail($owner['profileId'])->stations_visited);
    }

    public function test_blocked_profile_or_session_cannot_write_progress(): void
    {
        $guest = $this->guest();
        $this->walk($guest, 'rsvp');

        GuestProfile::whereKey($guest['profileId'])->update(['blocked_at' => now()]);
        $this->visit($guest, 'gallery')->assertForbidden()->assertJsonPath('code', 'PROFILE_BLOCKED');
        $this->asGuest($guest)->postJson('/api/v1/me/replay')->assertForbidden();

        GuestProfile::whereKey($guest['profileId'])->update(['blocked_at' => null]);
        DB::table('browser_sessions')->update(['blocked_at' => now()]);
        $this->visit($guest, 'gallery')->assertForbidden()->assertJsonPath('code', 'SESSION_BLOCKED');
        $this->assertSame(1, GuestProfile::findOrFail($guest['profileId'])->stations_visited);
    }

    public function test_progress_writes_need_the_guest_csrf_token(): void
    {
        $guest = $this->guest();
        $this->asGuest(['token' => $guest['token'], 'csrf' => str_repeat('0', 64)])
            ->postJson('/api/v1/me/replay')->assertStatus(419);
        $this->unencryptedCookies = [];
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/me/progress/visit', ['station' => 'rsvp'])->assertUnauthorized();
    }
}
