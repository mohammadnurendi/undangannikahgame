<?php

namespace App\Admin;

use App\Http\Requests\Admin\GuestFilters;
use App\Http\Requests\Admin\ListFilters;
use App\Models\GuestProfile;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * One query for the guest list, its count and its CSV export, so what an admin sees is
 * exactly what they download. Joins replace per-row lookups (no N+1).
 */
class GuestDirectory
{
    /** @return Builder<GuestProfile> */
    public static function query(GuestFilters $request): Builder
    {
        $f = $request->validated();
        [$from, $to] = $request->utcRange();
        // Same normalised name in more than one browser session: a hint for review, never merged.
        $duplicates = DB::table('guest_profiles')->select('name_key')->groupBy('name_key')->havingRaw('COUNT(DISTINCT browser_session_id) > 1');

        $query = GuestProfile::query()
            ->join('browser_sessions as s', 's.id', '=', 'guest_profiles.browser_session_id')
            ->leftJoin('rsvps as r', 'r.guest_profile_id', '=', 'guest_profiles.id')
            ->leftJoinSub($duplicates, 'dup', 'dup.name_key', '=', 'guest_profiles.name_key')
            ->select([
                'guest_profiles.id', 'guest_profiles.browser_session_id', 'guest_profiles.display_name', 'guest_profiles.avatar',
                'guest_profiles.created_at', 'guest_profiles.last_seen_at', 'guest_profiles.blocked_at',
                'guest_profiles.stations_visited', 'guest_profiles.game_started_at', 'guest_profiles.game_completed_at',
                's.blocked_at as session_blocked_at', 's.is_demo', 's.last_seen_at as session_last_seen_at',
                'r.status as rsvp_status', 'r.party_size as rsvp_party_size', 'r.updated_at as rsvp_updated_at',
                DB::raw('dup.name_key IS NOT NULL AS possible_duplicate'),
            ]);

        if ($q = trim((string) ($f['q'] ?? ''))) {
            $query->where(function (Builder $w) use ($q) {
                $w->where('guest_profiles.name_key', 'like', ListFilters::like(GuestProfile::nameKey($q)));
                if (preg_match('/^[0-9a-z]{4,26}$/i', $q)) {
                    $w->orWhere('guest_profiles.id', 'like', strtolower($q).'%');
                }
            });
        }
        match ($f['status'] ?? null) {
            'active' => $query->whereNull('guest_profiles.blocked_at')->whereNull('s.blocked_at'),
            'blocked' => $query->where(fn (Builder $w) => $w->whereNotNull('guest_profiles.blocked_at')->orWhereNotNull('s.blocked_at')),
            default => null,
        };
        match ($f['rsvp'] ?? null) {
            null => null,
            'none' => $query->whereNull('r.id'),
            default => $query->where('r.status', $f['rsvp']),
        };
        // Journey filter looks at the whole history: "completed" stays true after a replay.
        match ($f['progress'] ?? null) {
            'not_started' => $query->whereNull('guest_profiles.game_started_at'),
            'playing' => $query->whereNotNull('guest_profiles.game_started_at')->whereNull('guest_profiles.game_completed_at'),
            'completed' => $query->whereNotNull('guest_profiles.game_completed_at'),
            default => null,
        };
        if (! empty($f['duplicates'])) {
            $query->whereNotNull('dup.name_key');
        }
        if (isset($f['source'])) {
            $query->where('s.is_demo', $f['source'] === 'demo');
        }
        $from && $query->where('guest_profiles.created_at', '>=', $from);
        $to && $query->where('guest_profiles.created_at', '<', $to);

        return match ($f['sort'] ?? 'newest') {
            'oldest' => $query->orderBy('guest_profiles.created_at')->orderBy('guest_profiles.id'),
            'name' => $query->orderBy('guest_profiles.name_key')->orderBy('guest_profiles.id'),
            'last_seen' => $query->orderByDesc('guest_profiles.last_seen_at')->orderByDesc('guest_profiles.id'),
            default => $query->orderByDesc('guest_profiles.created_at')->orderByDesc('guest_profiles.id'),
        };
    }

    /** @return array<string, mixed> */
    public static function row(GuestProfile $p): array
    {
        return [
            'id' => $p->id,
            'sessionId' => $p->browser_session_id,
            'displayName' => $p->display_name,
            'avatar' => $p->avatar,
            'createdAt' => $p->created_at->toIso8601ZuluString(),
            'lastSeenAt' => $p->last_seen_at?->toIso8601ZuluString(),
            'profileBlocked' => $p->blocked_at !== null,
            'sessionBlocked' => $p->getAttribute('session_blocked_at') !== null,
            'isDemo' => (bool) $p->getAttribute('is_demo'),
            'possibleDuplicate' => (bool) $p->getAttribute('possible_duplicate'),
            'rsvpStatus' => $p->getAttribute('rsvp_status'),
            'rsvpPartySize' => $p->getAttribute('rsvp_party_size') === null ? null : (int) $p->getAttribute('rsvp_party_size'),
            'stationsVisited' => $p->stations_visited,
            'gameStartedAt' => $p->game_started_at?->toIso8601ZuluString(),
            'gameCompletedAt' => $p->game_completed_at?->toIso8601ZuluString(),
        ];
    }
}
