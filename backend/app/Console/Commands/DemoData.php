<?php

namespace App\Console\Commands;

use App\Guest\GameProgress;
use App\Models\GuestProfile;
use App\Support\Audit;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Simulated guests for local review and load checks. Refuses to run in production.
 * Every row hangs off a browser session with is_demo = true, so --clear removes demo
 * data only and never touches real guests.
 */
class DemoData extends Command
{
    protected $signature = 'wedding:demo-data {--profiles=2000 : Number of simulated profiles} {--clear : Remove all demo data instead} {--seed=2026 : Random seed for repeatable data}';

    protected $description = 'Create or remove clearly marked simulated guests (development only)';

    private const FIRST = ['Budi', 'Siti', 'Ahmad', 'Dewi', 'Rizki', 'Nur', 'Agus', 'Fitri', 'Hendra', 'Lestari', 'Fajar', 'Ayu', 'Dimas', 'Rina', 'Yusuf', 'Intan', 'Galih', 'Wulan', 'Ilham', 'Sari', 'Asep', 'Euis', 'Ujang', 'Neng', 'Dadang', 'Teti', 'Cecep', 'Yanti', 'Hasan', 'Aisyah', 'Bayu', 'Citra', 'Dodi', 'Eka', 'Feri', 'Gita', 'Hadi', 'Indah', 'Joko', 'Kiki', 'Lina', 'Mira', 'Nanda', 'Oki', 'Putri', 'Raka', 'Salsa', 'Taufik', 'Umi', 'Vina', 'Wahyu', 'Yogi', 'Zahra', 'Arif', 'Bunga', 'Cahya', 'Dian', 'Elsa', 'Fikri', 'Hana'];

    private const MIDDLE = ['', '', '', 'Nur', 'Dwi', 'Tri', 'Sri', 'Muhammad', 'Ayu', 'Putra', 'Putri', 'Rahma', 'Aditya', 'Kurnia'];

    private const LAST = ['Santoso', 'Rahmawati', 'Hidayat', 'Kusuma', 'Saputra', 'Lestari', 'Nugraha', 'Permana', 'Suryadi', 'Wijaya', 'Gunawan', 'Firmansyah', 'Maulana', 'Sopandi', 'Hermawan', 'Setiawan', 'Pratama', 'Ramadhan', 'Kurniawan', 'Hakim', 'Fauzi', 'Syahputra', 'Siregar', 'Nasution', 'Hasibuan', 'Purnama', 'Sutisna', 'Suherman', 'Rukmana', 'Supriatna', 'Mulyana', 'Kartika', 'Anggraini', 'Wulandari', 'Novianti', 'Handayani', 'Utami', 'Ningsih', 'Susanti', 'Fitriani', '', ''];

    public function handle(): int
    {
        if (app()->isProduction()) {
            $this->error('Data demo tidak boleh dibuat atau dihapus di production.');

            return self::FAILURE;
        }

        return $this->option('clear') ? $this->clear() : $this->generate(max(1, min(20000, (int) $this->option('profiles'))));
    }

    private function generate(int $target): int
    {
        mt_srand((int) $this->option('seed'));
        $now = CarbonImmutable::now('UTC');
        $sessions = $profiles = $rsvps = $visits = [];

        while (count($profiles) < $target) {
            $created = $now->subMinutes(mt_rand(10, 45 * 24 * 60));
            $sessionId = strtolower((string) Str::ulid($created));
            $perSession = min($target - count($profiles), $this->pick([1 => 60, 2 => 25, 3 => 15]));
            $sessionBlocked = mt_rand(1, 100) === 1;
            $lastSeen = $created->addMinutes(mt_rand(1, max(2, (int) $created->diffInMinutes($now))));

            $lastProfile = null;
            for ($i = 0; $i < $perSession; $i++) {
                $profileCreated = $created->addMinutes($i * mt_rand(1, 30));
                // About 4% reuse an earlier name on purpose, so "same name" hints look like a real invitation.
                $name = $profiles !== [] && mt_rand(1, 100) <= 4
                    ? (string) $profiles[mt_rand(0, count($profiles) - 1)]['display_name']
                    : trim((string) preg_replace('/\s+/', ' ', implode(' ', [$this->any(self::FIRST), $this->any(self::MIDDLE), $this->any(self::LAST)])));
                $lastProfile = strtolower((string) Str::ulid($profileCreated));
                $profiles[] = [
                    'id' => $lastProfile, 'browser_session_id' => $sessionId, 'display_name' => $name, 'name_key' => GuestProfile::nameKey($name),
                    'avatar' => mt_rand(0, 1) ? 'male' : 'female', 'last_seen_at' => $lastSeen, 'created_at' => $profileCreated, 'updated_at' => $profileCreated,
                    'blocked_at' => mt_rand(1, 50) === 1 ? $lastSeen : null, 'block_reason' => null,
                ];

                if (mt_rand(1, 100) <= 75) {
                    $status = $this->pick(['attending' => 60, 'not_attending' => 20, 'undecided' => 20]);
                    $answered = $profileCreated->addMinutes(mt_rand(1, 600))->min($now);
                    $rsvps[] = [
                        'guest_profile_id' => $lastProfile, 'respondent_name' => $name, 'status' => $status,
                        'party_size' => match ($status) {
                            'not_attending' => 0,
                            'undecided' => mt_rand(1, 3),
                            default => $this->pick([1 => 25, 2 => 40, 3 => 15, 4 => 12, 5 => 8]),
                        },
                        'last_updated_by' => 'guest', 'created_at' => $answered, 'updated_at' => $answered,
                    ];

                    // Journey follows the real rule: Buku Tamu needs the RSVP, then stations in order.
                    $reached = (int) $this->pick([1 => 10, 2 => 7, 3 => 7, 4 => 7, 5 => 9, 6 => 60]);
                    $at = $answered;
                    foreach (array_slice(GameProgress::STATIONS, 0, $reached) as $station) {
                        $visits[] = ['guest_profile_id' => $lastProfile, 'game_run' => 1, 'station' => $station, 'created_at' => $at];
                        $at = $at->addSeconds(mt_rand(20, 240))->min($now);
                    }
                    $profiles[array_key_last($profiles)] = [...end($profiles),
                        'stations_visited' => $reached, 'intro_seen_at' => $profileCreated, 'game_started_at' => $answered,
                        'game_completed_at' => $reached === count(GameProgress::STATIONS) ? $at : null,
                    ];
                } else {
                    $profiles[array_key_last($profiles)] = [...end($profiles), 'stations_visited' => 0, 'intro_seen_at' => mt_rand(0, 1) ? $profileCreated : null, 'game_started_at' => null, 'game_completed_at' => null];
                }
            }

            $sessions[] = [
                'id' => $sessionId, 'token_hash' => hash('sha256', random_bytes(32)), 'profiles_created' => $perSession, 'is_demo' => true,
                'active_profile_id' => null, 'last_seen_at' => $lastSeen, 'expires_at' => $lastSeen->addYear(),
                'blocked_at' => $sessionBlocked ? $lastSeen : null, 'created_at' => $created, 'updated_at' => $lastSeen,
                '_active' => $lastProfile,
            ];
        }

        DB::transaction(function () use ($sessions, $profiles, $rsvps, $visits) {
            foreach (array_chunk($sessions, 500) as $chunk) {
                DB::table('browser_sessions')->insert(array_map(fn ($s) => array_diff_key($s, ['_active' => 1]), $chunk));
            }
            foreach (array_chunk($profiles, 500) as $chunk) {
                DB::table('guest_profiles')->insert($chunk);
            }
            foreach ($sessions as $s) {
                DB::table('browser_sessions')->where('id', $s['id'])->update(['active_profile_id' => $s['_active']]);
            }
            foreach (array_chunk($rsvps, 500) as $chunk) {
                DB::table('rsvps')->insert($chunk);
                $ids = DB::table('rsvps')->whereIn('guest_profile_id', array_column($chunk, 'guest_profile_id'))->pluck('id', 'guest_profile_id');
                DB::table('rsvp_history')->insert(array_map(fn ($r) => [
                    'rsvp_id' => $ids[$r['guest_profile_id']], 'actor_type' => 'guest', 'actor_id' => null,
                    'respondent_name' => $r['respondent_name'], 'status' => $r['status'], 'party_size' => $r['party_size'], 'created_at' => $r['created_at'],
                ], $chunk));
            }
            foreach (array_chunk($visits, 1000) as $chunk) {
                DB::table('station_visits')->insert($chunk);
            }
        });

        Audit::record('system.demo_data_generated', null, null, ['sessions' => count($sessions), 'profiles' => count($profiles), 'rsvps' => count($rsvps)]);
        $this->info(sprintf('Data demo dibuat: %d sesi, %d profil, %d RSVP (ditandai DEMO).', count($sessions), count($profiles), count($rsvps)));

        return self::SUCCESS;
    }

    private function clear(): int
    {
        $counts = DB::transaction(function () {
            $demoSessions = DB::table('browser_sessions')->where('is_demo', true)->select('id');
            $demoProfiles = DB::table('guest_profiles')->whereIn('browser_session_id', $demoSessions)->select('id');
            $demoRsvps = DB::table('rsvps')->whereIn('guest_profile_id', $demoProfiles)->select('id');

            // Demo rows only: real guests' RSVP history is never deleted.
            DB::table('rsvp_history')->whereIn('rsvp_id', DB::table('rsvps')->whereIn('guest_profile_id', $demoProfiles)->select('id'))->delete();
            $rsvps = DB::table('rsvps')->whereIn('id', DB::query()->fromSub($demoRsvps, 'x')->select('id'))->delete();
            DB::table('browser_sessions')->where('is_demo', true)->update(['active_profile_id' => null]);
            $profiles = DB::table('guest_profiles')->whereIn('browser_session_id', DB::table('browser_sessions')->where('is_demo', true)->select('id'))->delete();
            // station_visits of these profiles go with them (foreign key cascade).
            $sessions = DB::table('browser_sessions')->where('is_demo', true)->delete();

            return compact('sessions', 'profiles', 'rsvps');
        });

        Audit::record('system.demo_data_cleared', null, null, $counts);
        $this->info("Data demo dihapus: {$counts['sessions']} sesi, {$counts['profiles']} profil, {$counts['rsvps']} RSVP. Data nyata tidak disentuh.");

        return self::SUCCESS;
    }

    /** @param  list<string>  $list */
    private function any(array $list): string
    {
        return $list[mt_rand(0, count($list) - 1)];
    }

    /** @param  array<int|string, int>  $weights */
    private function pick(array $weights): int|string
    {
        $roll = mt_rand(1, array_sum($weights));
        foreach ($weights as $value => $weight) {
            if (($roll -= $weight) <= 0) {
                return $value;
            }
        }

        return array_key_first($weights);
    }
}
