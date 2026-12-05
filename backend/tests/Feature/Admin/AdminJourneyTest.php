<?php

namespace Tests\Feature\Admin;

use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** What a guest does in the game shows up in the dashboard from real stored data. */
class AdminJourneyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // demo-data writes synthetic media files: keep them off the real private disk.
        Storage::fake(config('wedding.memories.disk'));
    }

    /** Plays a real guest through the API: profile, RSVP, then $stations stations. */
    private function play(string $name, int $stations, bool $replay = false): string
    {
        $guest = $this->startGuestSession();
        $id = $this->createProfile($guest, $name)->json('data.id');
        $this->asGuest($guest)->postJson('/api/v1/me/progress/intro')->assertOk();
        $this->asGuest($guest)->putJson('/api/v1/me/rsvp', ['name' => $name, 'status' => 'attending', 'partySize' => 3])->assertOk();
        foreach (array_slice(['rsvp', 'gallery', 'event', 'gift', 'wishes', 'couple'], 0, $stations) as $station) {
            $this->asGuest($guest)->postJson('/api/v1/me/progress/visit', ['station' => $station])->assertOk();
        }
        if ($replay) {
            $this->asGuest($guest)->postJson('/api/v1/me/replay')->assertOk();
        }

        return $id;
    }

    private function names($response): array
    {
        return collect($response->viewData('page')['props']['guests']['data'])->pluck('displayName')->sort()->values()->all();
    }

    public function test_guest_list_shows_and_filters_journey_progress(): void
    {
        $this->play('Selesai Lalu Ulang', 6, replay: true);
        $this->play('Di Tengah Jalan', 3);
        $this->seedGuest('Belum Main');
        $this->actingAsAdmin();

        $this->assertSame(['Selesai Lalu Ulang'], $this->names($this->get('/admin/guests?progress=completed')));
        $this->assertSame(['Di Tengah Jalan'], $this->names($this->get('/admin/guests?progress=playing')));
        $this->assertSame(['Belum Main'], $this->names($this->get('/admin/guests?progress=not_started')));
        $this->get('/admin/guests?progress=semua')->assertSessionHasErrors('progress');

        $row = collect($this->get('/admin/guests')->viewData('page')['props']['guests']['data'])->firstWhere('displayName', 'Di Tengah Jalan');
        $this->assertSame(3, $row['stationsVisited']);
        $this->assertNotNull($row['gameStartedAt']);
        $this->assertNull($row['gameCompletedAt']);
    }

    public function test_guest_detail_shows_the_current_run_and_first_completion(): void
    {
        $id = $this->play('Tamu Detail', 6, replay: true);
        $this->actingAsAdmin();

        $this->get("/admin/guests/{$id}")->assertOk()->assertInertia(fn ($page) => $page
            ->where('journey.run', 2)
            ->where('journey.stationsVisited', 0)
            ->where('journey.stations.0.visitedAt', null)
            ->whereNot('journey.completedAt', null)
            ->whereNot('journey.introSeenAt', null)
            ->where('rsvp.partySize', 3)
            ->where('rsvp.lastUpdatedBy', 'guest'));
    }

    public function test_overview_counts_the_journey_funnel(): void
    {
        $this->play('Satu', 6);
        $this->play('Dua', 2);
        $this->seedGuest('Tiga');
        $this->actingAsAdmin();

        $this->get('/admin')->assertOk()->assertInertia(fn ($page) => $page
            ->where('metrics.journey.started', 2)
            ->where('metrics.journey.completed', 1)
            ->where('metrics.journey.stations.0', ['id' => 'rsvp', 'profiles' => 2])
            ->where('metrics.journey.stations.1', ['id' => 'gallery', 'profiles' => 2])
            ->where('metrics.journey.stations.5', ['id' => 'couple', 'profiles' => 1])
            ->where('metrics.recentGuestActivity', fn ($items) => collect($items)->where('action', 'guest.game_completed')->pluck('profileName')->all() === ['Satu']));
    }

    public function test_guest_export_includes_progress_columns(): void
    {
        $this->play('Ekspor Jalan', 4);
        $this->actingAsAdmin();
        $this->withSession(['auth.password_confirmed_at' => time()]);

        $csv = $this->get('/admin/exports/guests')->assertOk()->streamedContent();
        $this->assertStringContainsString('"Pos (perjalanan saat ini)","Pertama selesai (WIB)"', $csv);
        $this->assertStringContainsString(',4/6,', $csv);
    }

    public function test_demo_journeys_follow_the_station_rules_and_are_cleared_with_demo_data(): void
    {
        Artisan::call('wedding:demo-data', ['--profiles' => 300]);

        // Never a station without the RSVP, never a gap, counter matches the rows.
        $this->assertSame(0, GuestProfile::where('stations_visited', '>', 0)->whereDoesntHave('rsvp')->count());
        $mismatch = DB::table('guest_profiles as p')
            ->leftJoin('station_visits as v', fn ($j) => $j->on('v.guest_profile_id', '=', 'p.id')->on('v.game_run', '=', 'p.game_run'))
            ->select('p.id')->groupBy('p.id', 'p.stations_visited')->havingRaw('COUNT(v.id) <> p.stations_visited')->count();
        $this->assertSame(0, $mismatch);
        $this->assertSame(GuestProfile::where('stations_visited', 6)->count(), GuestProfile::whereNotNull('game_completed_at')->count());

        Artisan::call('wedding:demo-data', ['--clear' => true]);
        $this->assertSame(0, DB::table('station_visits')->count());
    }
}
