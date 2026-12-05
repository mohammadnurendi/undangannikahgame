<?php

namespace App\Guest;

use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Support\Audit;
use App\Support\WeddingSettings;
use Illuminate\Support\Facades\DB;

/**
 * Server-side journey progress, mirroring the game's guard rule (game.js `wall()`): a station opens
 * only after every earlier station is done, so progress is always a prefix of STATIONS.
 * Each write locks the profile row; revisiting a finished station writes nothing (naturally idempotent).
 */
class GameProgress
{
    /** Same IDs and order as sites/rifqi-nadzhifah-game/dist/js/data/stations.js. */
    public const STATIONS = ['rsvp', 'gallery', 'event', 'gift', 'wishes', 'couple'];

    /** @return array<string, mixed> */
    public static function state(GuestProfile $profile): array
    {
        return [
            'run' => $profile->game_run,
            'visited' => array_slice(self::STATIONS, 0, $profile->stations_visited),
            'completed' => $profile->stations_visited === count(self::STATIONS),
            'introSeen' => $profile->intro_seen_at !== null,
        ];
    }

    /**
     * $run: the play-through the client was in; a visit queued before "Main ulang" must not land in the new run.
     *
     * @return array<string, mixed>
     */
    public function visit(GuestProfile $profile, string $station, BrowserSession $actor, ?int $run = null): array
    {
        $index = array_search($station, self::STATIONS, true);

        return DB::transaction(function () use ($profile, $station, $index, $actor, $run) {
            $locked = GuestProfile::whereKey($profile->getKey())->lockForUpdate()->firstOrFail();

            if ($run !== null && $run !== $locked->game_run) {
                throw new ApiException(409, 'STALE_RUN', 'Perjalanan ini sudah dimulai ulang. Progres lama tidak dipakai lagi.');
            }

            if ($index > $locked->stations_visited) {
                throw new ApiException(409, 'STATION_LOCKED', 'Pos ini belum terbuka. Selesaikan pos sebelumnya dulu, ya.');
            }
            if ($index < $locked->stations_visited) {
                return self::state($locked);
            }
            // Buku Tamu counts only once the RSVP is stored, unless the couple closed RSVP.
            if ($station === 'rsvp' && WeddingSettings::get('rsvp.enabled') && ! Rsvp::where('guest_profile_id', $locked->id)->exists()) {
                throw new ApiException(409, 'RSVP_REQUIRED', 'Simpan konfirmasi kehadiran dulu agar bisa lanjut.');
            }

            DB::table('station_visits')->insert(['guest_profile_id' => $locked->id, 'game_run' => $locked->game_run, 'station' => $station, 'created_at' => now()]);
            $completed = $locked->stations_visited + 1 === count(self::STATIONS);
            $locked->forceFill([
                'stations_visited' => $locked->stations_visited + 1,
                'game_started_at' => $locked->game_started_at ?? now(),
                'game_completed_at' => $completed ? ($locked->game_completed_at ?? now()) : $locked->game_completed_at,
                'last_seen_at' => now(),
            ])->save();

            if ($completed) {
                Audit::record('guest.game_completed', $actor, $locked, ['run' => $locked->game_run]);
            }

            return self::state($locked);
        }, attempts: 3);
    }

    /**
     * Starts the next run. Only progress resets; RSVP and every other record stay untouched.
     *
     * @return array<string, mixed>
     */
    public function replay(GuestProfile $profile, BrowserSession $actor): array
    {
        return DB::transaction(function () use ($profile, $actor) {
            $locked = GuestProfile::whereKey($profile->getKey())->lockForUpdate()->firstOrFail();
            // Nothing to reset (fresh run, or a retried/double-clicked replay): no new run.
            if ($locked->stations_visited > 0) {
                $locked->forceFill(['game_run' => $locked->game_run + 1, 'stations_visited' => 0, 'last_seen_at' => now()])->save();
                Audit::record('guest.game_replayed', $actor, $locked, ['run' => $locked->game_run]);
            }

            return self::state($locked);
        }, attempts: 3);
    }

    /**
     * The couple's greeting autoplays only until it has been seen once.
     *
     * @return array<string, mixed>
     */
    public function markIntroSeen(GuestProfile $profile): array
    {
        GuestProfile::whereKey($profile->getKey())->whereNull('intro_seen_at')->update(['intro_seen_at' => now()]);

        return self::state($profile->refresh());
    }
}
