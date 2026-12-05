<?php

namespace App\Console\Commands;

use App\Guest\GameProgress;
use App\Models\GuestProfile;
use App\Support\Audit;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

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

        $memories = $this->memories(array_map('strval', array_column($profiles, 'id')), $now);
        Audit::record('system.demo_data_generated', null, null, ['sessions' => count($sessions), 'profiles' => count($profiles), 'rsvps' => count($rsvps), 'memories' => $memories]);
        $this->info("Kenangan demo: {$memories['text']} ucapan, {$memories['audio']} voice note, {$memories['video']} video (media sintetis).");
        $this->info(sprintf('Data demo dibuat: %d sesi, %d profil, %d RSVP (ditandai DEMO).', count($sessions), count($profiles), count($rsvps)));

        return self::SUCCESS;
    }

    /**
     * Synthetic memories for dashboard review: tones and test patterns made by ffmpeg, copied under random
     * keys exactly like real uploads. Without ffmpeg only written wishes are created.
     *
     * @param  list<string>  $profileIds
     * @return array{text: int, audio: int, video: int}
     */
    private function memories(array $profileIds, CarbonImmutable $now): array
    {
        $disk = Storage::disk(config('wedding.memories.disk'));
        $seeds = [];
        foreach (['audio' => ['-f', 'lavfi', '-i', 'sine=frequency=523:duration=4', '-ac', '1', '-c:a', 'libopus', '-b:a', '24k'],
            'video' => ['-f', 'lavfi', '-i', 'testsrc=size=480x360:rate=24:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libvpx', '-b:v', '150k', '-c:a', 'libopus', '-b:a', '24k', '-shortest']] as $kind => $args) {
            $path = tempnam(sys_get_temp_dir(), 'jbdemo').'.webm';
            $process = new Process(['ffmpeg', '-v', 'error', '-y', ...$args, $path]);
            $process->setTimeout(60)->run();
            $process->isSuccessful() ? $seeds[$kind] = $path : $this->warn("ffmpeg tidak tersedia: {$kind} demo dilewati.");
        }
        $wishes = ['Selamat menempuh hidup baru, semoga sakinah mawaddah warahmah.', 'Barakallahu lakuma wa baraka alaikuma. Bahagia selalu!',
            'Semoga langgeng sampai kakek nenek, Rifqi & Nadzhifah.', 'Turut berbahagia! Maaf belum bisa hadir, doa terbaik dari jauh.',
            'Wilujeng nikah! Mugia janten kulawarga anu bagja.', 'Selamat ya, semoga jadi keluarga yang penuh berkah.'];
        $counts = ['text' => 0, 'audio' => 0, 'video' => 0];
        $memoryRows = $versionRows = [];
        foreach ($profileIds as $profileId) {
            foreach (['text' => 45, 'audio' => 18, 'video' => 10] as $kind => $chance) {
                if (mt_rand(1, 100) > $chance || ($kind !== 'text' && ! isset($seeds[$kind]))) {
                    continue;
                }
                $at = $now->subMinutes(mt_rand(5, 40 * 24 * 60));
                $memoryId = strtolower((string) Str::ulid($at));
                $versionId = strtolower((string) Str::ulid($at));
                $revisions = mt_rand(1, 100) <= 15 ? 2 : 1;
                $version = ['id' => $versionId, 'memory_id' => $memoryId, 'version_no' => $revisions, 'idempotency_key' => 'demo-'.$versionId,
                    'status' => 'active', 'consent_at' => $at, 'created_at' => $at, 'body' => null, 'storage_key' => null, 'mime' => null, 'container' => null,
                    'codecs' => null, 'bytes' => 0, 'duration_ms' => null, 'width' => null, 'height' => null, 'sha256' => null];
                if ($kind === 'text') {
                    $version['body'] = $wishes[mt_rand(0, count($wishes) - 1)];
                    $version['bytes'] = strlen($version['body']);
                } else {
                    $key = config('wedding.memories.dir')."/{$kind}/".$at->format('Y-m').'/'.bin2hex(random_bytes(16)).'.webm';
                    $disk->makeDirectory(dirname($key));
                    copy($seeds[$kind], $disk->path($key));
                    $version = [...$version, 'storage_key' => $key, 'mime' => "{$kind}/webm", 'container' => 'webm', 'codecs' => $kind === 'audio' ? 'opus' : 'vp8,opus',
                        'bytes' => filesize($seeds[$kind]), 'duration_ms' => $kind === 'audio' ? 4000 : 3000, 'width' => $kind === 'video' ? 480 : null,
                        'height' => $kind === 'video' ? 360 : null, 'sha256' => hash_file('sha256', $seeds[$kind])];
                }
                $memoryRows[] = ['id' => $memoryId, 'guest_profile_id' => $profileId, 'kind' => $kind, 'active_version_id' => $versionId, 'successful_count' => $revisions,
                    'last_submitted_at' => $at, 'read_at' => mt_rand(1, 100) <= 40 ? $at : null, 'favorite_at' => mt_rand(1, 100) <= 8 ? $at : null,
                    'created_at' => $at, 'updated_at' => $at];
                $versionRows[] = $version;
                $counts[$kind]++;
            }
        }
        DB::transaction(function () use ($memoryRows, $versionRows) {
            foreach (array_chunk($memoryRows, 500) as $chunk) {
                DB::table('memories')->insert($chunk);
            }
            foreach (array_chunk($versionRows, 500) as $chunk) {
                DB::table('memory_versions')->insert($chunk);
            }
        });
        array_map('unlink', $seeds);

        return $counts;
    }

    private function clear(): int
    {
        // Demo media files first (rows go with the profiles below); real guests' files are never listed here.
        $demoFiles = DB::table('memory_versions as v')->join('memories as m', 'm.id', '=', 'v.memory_id')
            ->join('guest_profiles as p', 'p.id', '=', 'm.guest_profile_id')->join('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->where('s.is_demo', true)->whereNotNull('v.storage_key')->pluck('v.storage_key')->all();
        Storage::disk(config('wedding.memories.disk'))->delete($demoFiles);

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
