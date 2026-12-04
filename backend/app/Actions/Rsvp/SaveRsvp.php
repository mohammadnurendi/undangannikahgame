<?php

namespace App\Actions\Rsvp;

use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Models\RsvpHistory;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Facades\DB;

/**
 * Creates or updates the single RSVP of a profile. The profile row is locked so concurrent
 * saves are serialised; identical re-submissions (retries) change nothing and add no history.
 * Never touches the profile itself or any other guest data.
 */
class SaveRsvp
{
    /**
     * @param  array{name: string, status: string, partySize: int|null}  $data  validated input
     * @return array{rsvp: Rsvp, changed: bool}
     */
    public function handle(GuestProfile $profile, array $data, Authenticatable $actor): array
    {
        $values = [
            'respondent_name' => $data['name'],
            'status' => $data['status'],
            // Not attending never adds to the headcount; undecided keeps the planned size.
            'party_size' => $data['status'] === 'not_attending' ? 0 : (int) ($data['partySize'] ?? 1),
        ];
        $isAdmin = $actor instanceof User;

        return DB::transaction(function () use ($profile, $values, $actor, $isAdmin) {
            GuestProfile::whereKey($profile->getKey())->lockForUpdate()->firstOrFail();
            $rsvp = Rsvp::where('guest_profile_id', $profile->getKey())->first();

            if ($rsvp !== null && $rsvp->only(array_keys($values)) === $values) {
                return ['rsvp' => $rsvp, 'changed' => false];
            }

            $before = $rsvp?->only(array_keys($values));
            $rsvp ??= (new Rsvp)->forceFill(['guest_profile_id' => $profile->getKey()]);
            $rsvp->forceFill([
                ...$values,
                'last_updated_by' => $isAdmin ? 'admin' : 'guest',
                'updated_by_admin_id' => $isAdmin ? $actor->getAuthIdentifier() : null,
            ])->save();

            (new RsvpHistory)->forceFill([
                'rsvp_id' => $rsvp->id,
                'actor_type' => $isAdmin ? 'admin' : 'guest',
                'actor_id' => (string) $actor->getAuthIdentifier(),
                ...$values,
            ])->save();

            if (! $isAdmin) {
                $profile->forceFill(['last_seen_at' => now()])->save();
            }
            Audit::record($isAdmin ? 'admin.rsvp_updated' : 'guest.rsvp_saved', $actor, $profile, [
                'from' => $before === null ? null : ['status' => $before['status'], 'party_size' => $before['party_size']],
                'to' => ['status' => $values['status'], 'party_size' => $values['party_size']],
            ]);

            return ['rsvp' => $rsvp, 'changed' => true];
        }, attempts: 3);
    }
}
