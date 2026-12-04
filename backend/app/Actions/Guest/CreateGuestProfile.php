<?php

namespace App\Actions\Guest;

use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Support\Audit;
use App\Support\WeddingSettings;
use Illuminate\Support\Facades\DB;

/**
 * Creates a guest profile while enforcing the per-session quota atomically.
 * The session row is locked (SELECT … FOR UPDATE) so concurrent requests are serialised.
 */
class CreateGuestProfile
{
    public function handle(BrowserSession $session, string $displayName, string $avatar): GuestProfile
    {
        return DB::transaction(function () use ($session, $displayName, $avatar) {
            $locked = BrowserSession::whereKey($session->getKey())->lockForUpdate()->firstOrFail();

            $max = WeddingSettings::int('guest.max_profiles');
            if ($locked->profiles_created >= $max) {
                throw new ApiException(409, 'PROFILE_LIMIT_REACHED', "Browser ini sudah memakai batas {$max} profil tamu. Silakan pilih profil yang sudah ada.");
            }

            $profile = $locked->profiles()->create(['display_name' => $displayName, 'avatar' => $avatar]);
            $profile->forceFill(['last_seen_at' => now()])->save();
            $locked->forceFill([
                'profiles_created' => $locked->profiles_created + 1,
                'active_profile_id' => $profile->getKey(),
            ])->save();

            Audit::record('guest.profile_created', $locked, $profile);

            return $profile;
        }, attempts: 3);
    }
}
