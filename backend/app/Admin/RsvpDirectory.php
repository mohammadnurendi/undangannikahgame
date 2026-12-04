<?php

namespace App\Admin;

use App\Http\Requests\Admin\ListFilters;
use App\Http\Requests\Admin\RsvpFilters;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

class RsvpDirectory
{
    /** @return Builder<Rsvp> */
    public static function query(RsvpFilters $request): Builder
    {
        $f = $request->validated();
        [$from, $to] = $request->utcRange();

        $query = Rsvp::query()
            ->join('guest_profiles as p', 'p.id', '=', 'rsvps.guest_profile_id')
            ->join('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->select([
                'rsvps.id', 'rsvps.guest_profile_id', 'rsvps.respondent_name', 'rsvps.status', 'rsvps.party_size',
                'rsvps.last_updated_by', 'rsvps.created_at', 'rsvps.updated_at',
                'p.display_name', 'p.avatar', 'p.blocked_at as profile_blocked_at', 's.blocked_at as session_blocked_at', 's.is_demo',
            ]);

        if ($q = trim((string) ($f['q'] ?? ''))) {
            $like = ListFilters::like(GuestProfile::nameKey($q));
            $query->where(fn (Builder $w) => $w->where('p.name_key', 'like', $like)->orWhere('rsvps.respondent_name', 'like', $like)
                ->orWhere('rsvps.guest_profile_id', 'like', strtolower(preg_replace('/[^0-9a-z]/i', '', $q)).'%'));
        }
        isset($f['status']) && $query->where('rsvps.status', $f['status']);
        isset($f['source']) && $query->where('s.is_demo', $f['source'] === 'demo');
        $from && $query->where('rsvps.updated_at', '>=', $from);
        $to && $query->where('rsvps.updated_at', '<', $to);

        return match ($f['sort'] ?? 'updated_desc') {
            'updated_asc' => $query->orderBy('rsvps.updated_at')->orderBy('rsvps.id'),
            'name' => $query->orderBy('p.name_key')->orderBy('rsvps.id'),
            'party_desc' => $query->orderByDesc('rsvps.party_size')->orderByDesc('rsvps.id'),
            default => $query->orderByDesc('rsvps.updated_at')->orderByDesc('rsvps.id'),
        };
    }

    /** @return array<string, mixed> */
    public static function row(Rsvp $r): array
    {
        return [
            'id' => $r->id,
            'profileId' => $r->guest_profile_id,
            'displayName' => $r->getAttribute('display_name'),
            'avatar' => $r->getAttribute('avatar'),
            'respondentName' => $r->respondent_name,
            'status' => $r->status,
            'partySize' => $r->party_size,
            'lastUpdatedBy' => $r->last_updated_by,
            'blocked' => $r->getAttribute('profile_blocked_at') !== null || $r->getAttribute('session_blocked_at') !== null,
            'isDemo' => (bool) $r->getAttribute('is_demo'),
            'createdAt' => Carbon::parse($r->created_at)->toIso8601ZuluString(),
            'updatedAt' => Carbon::parse($r->updated_at)->toIso8601ZuluString(),
        ];
    }

    /**
     * Headcount figures: confirmed attendance never includes undecided or not-attending answers.
     *
     * @return array{responses: int, attending: int, notAttending: int, undecided: int, expectedPeople: int, undecidedPeople: int}
     */
    public static function summary(?bool $demo = null): array
    {
        $rows = Rsvp::query()
            ->join('guest_profiles as p', 'p.id', '=', 'rsvps.guest_profile_id')
            ->join('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->when($demo !== null, fn (Builder $q) => $q->where('s.is_demo', $demo))
            ->groupBy('rsvps.status')
            ->selectRaw('rsvps.status, COUNT(*) AS responses, COALESCE(SUM(rsvps.party_size), 0) AS people')
            ->get()->keyBy('status');

        $count = fn (string $status, string $field) => (int) ($rows[$status]->{$field} ?? 0);

        return [
            'responses' => (int) $rows->sum('responses'),
            'attending' => $count('attending', 'responses'),
            'notAttending' => $count('not_attending', 'responses'),
            'undecided' => $count('undecided', 'responses'),
            'expectedPeople' => $count('attending', 'people'),
            'undecidedPeople' => $count('undecided', 'people'),
        ];
    }
}
