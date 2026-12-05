<?php

namespace App\Admin;

use App\Guest\GameProgress;
use App\Models\BrowserSession;
use App\Support\WeddingSettings;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Overview figures from aggregate SQL only. Profiles are self-reported entries, not verified
 * people; "expected" headcount comes from attending RSVPs; actual attendance needs check-in.
 */
class OverviewMetrics
{
    public const PERIODS = ['7d' => 7, '30d' => 30, '90d' => 90];

    /** @return array<string, mixed> */
    public static function build(string $period): array
    {
        $tz = config('wedding.display_timezone');
        $days = self::PERIODS[$period] ?? 30;
        $start = CarbonImmutable::now($tz)->startOfDay()->subDays($days - 1);

        $profiles = DB::table('guest_profiles as p')
            ->join('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw('SUM(p.blocked_at IS NULL AND s.blocked_at IS NULL) AS active')
            ->selectRaw('SUM(p.blocked_at IS NOT NULL OR s.blocked_at IS NOT NULL) AS blocked')
            ->selectRaw('SUM(s.is_demo) AS demo')
            ->first();

        return [
            'period' => array_key_exists($period, self::PERIODS) ? $period : '30d',
            'profiles' => [
                'total' => (int) $profiles->total,
                'active' => (int) $profiles->active,
                'blocked' => (int) $profiles->blocked,
                'demo' => (int) $profiles->demo,
                'sessions' => BrowserSession::count(),
            ],
            'rsvp' => RsvpDirectory::summary(),
            'journey' => self::journey(),
            'memories' => MemoryDirectory::summary(),
            'gifts' => GiftDirectory::summary(),
            'expectedGuests' => WeddingSettings::int('event.expected_guests'),
            'rsvpEnabled' => (bool) WeddingSettings::get('rsvp.enabled'),
            'trend' => self::trend($start, $days, $tz),
            'recentGuestActivity' => self::recentGuestActivity(),
        ];
    }

    /**
     * Game journey funnel: how many profiles ever started, finished, and reached each station (any run).
     *
     * @return array<string, mixed>
     */
    private static function journey(): array
    {
        $totals = DB::table('guest_profiles')
            ->selectRaw('SUM(game_started_at IS NOT NULL) AS started, SUM(game_completed_at IS NOT NULL) AS completed')
            ->first();
        $reached = DB::table('station_visits')->groupBy('station')->selectRaw('station, COUNT(DISTINCT guest_profile_id) AS n')->pluck('n', 'station');

        return [
            'started' => (int) $totals->started,
            'completed' => (int) $totals->completed,
            'stations' => array_map(fn (string $s) => ['id' => $s, 'profiles' => (int) ($reached[$s] ?? 0)], GameProgress::STATIONS),
        ];
    }

    /**
     * Daily new profiles and RSVP updates per Jakarta calendar day, gaps filled with zero.
     *
     * @return array<int, array{date: string, profiles: int, rsvps: int}>
     */
    private static function trend(CarbonImmutable $start, int $days, string $tz): array
    {
        $offset = $start->format('P');
        $daily = fn (string $table) => DB::table($table)
            ->where('created_at', '>=', $start->utc())
            ->selectRaw("DATE(CONVERT_TZ(created_at, '+00:00', ?)) AS day, COUNT(*) AS n", [$offset])
            ->groupBy('day')->pluck('n', 'day');

        $profiles = $daily('guest_profiles');
        $rsvps = $daily('rsvp_history');

        return collect(range(0, $days - 1))->map(function (int $i) use ($start, $profiles, $rsvps) {
            $day = $start->addDays($i)->format('Y-m-d');

            return ['date' => $day, 'profiles' => (int) ($profiles[$day] ?? 0), 'rsvps' => (int) ($rsvps[$day] ?? 0)];
        })->values()->all();
    }

    /**
     * Latest guest actions straight from the data (new profiles, guest RSVP answers, finished journeys),
     * so it is always in sync with what is stored.
     *
     * @return array<int, array<string, mixed>>
     */
    private static function recentGuestActivity(): array
    {
        $profiles = DB::table('guest_profiles')->latest('created_at')->limit(8)
            ->get(['id', 'display_name', 'created_at'])
            ->map(fn ($p) => ['key' => 'p'.$p->id, 'action' => 'guest.profile_created', 'profileId' => $p->id, 'profileName' => $p->display_name, 'status' => null, 'at' => $p->created_at]);
        $answers = DB::table('rsvp_history as h')->join('rsvps as r', 'r.id', '=', 'h.rsvp_id')->join('guest_profiles as p', 'p.id', '=', 'r.guest_profile_id')
            ->where('h.actor_type', 'guest')->latest('h.created_at')->limit(8)
            ->get(['h.id', 'p.id as profile_id', 'p.display_name', 'h.status', 'h.created_at'])
            ->map(fn ($h) => ['key' => 'r'.$h->id, 'action' => 'guest.rsvp_saved', 'profileId' => $h->profile_id, 'profileName' => $h->display_name, 'status' => $h->status, 'at' => $h->created_at]);

        $finished = DB::table('guest_profiles')->whereNotNull('game_completed_at')->latest('game_completed_at')->limit(8)
            ->get(['id', 'display_name', 'game_completed_at'])
            ->map(fn ($p) => ['key' => 'g'.$p->id, 'action' => 'guest.game_completed', 'profileId' => $p->id, 'profileName' => $p->display_name, 'status' => null, 'at' => $p->game_completed_at]);

        return $profiles->concat($answers)->concat($finished)->sortByDesc('at')->take(8)->map(fn (array $a) => [
            'id' => $a['key'],
            'action' => $a['action'],
            'profileId' => $a['profileId'],
            'profileName' => $a['profileName'],
            'status' => $a['status'],
            'createdAt' => CarbonImmutable::parse($a['at'], 'UTC')->toIso8601ZuluString(),
        ])->values()->all();
    }
}
