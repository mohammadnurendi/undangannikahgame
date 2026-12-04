<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Guest\GuestProfileRequest;
use App\Http\Resources\GuestProfileResource;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Support\Audit;
use Illuminate\Http\Request;

/** The currently selected profile of the caller's own guest session. */
class MeController extends Controller
{
    public function show(Request $request): GuestProfileResource
    {
        return new GuestProfileResource(self::activeProfile($request));
    }

    public function update(GuestProfileRequest $request): GuestProfileResource
    {
        $profile = self::activeProfile($request);
        $profile->update(array_filter([
            'display_name' => $request->validated('displayName'),
            'avatar' => $request->validated('avatar'),
        ], fn ($value) => $value !== null));

        if ($profile->wasChanged()) {
            Audit::record('guest.profile_updated', $request->user('guest_session'), $profile, ['fields' => array_keys($profile->getChanges())]);
        }

        return new GuestProfileResource($profile);
    }

    /**
     * Active, non-blocked profile of the caller's session; blocked profiles are refused server-side.
     * The game sends X-Guest-Profile with the profile it is showing: when another tab switched the
     * session's active profile, writes are refused instead of landing on the wrong profile.
     */
    public static function activeProfile(Request $request): GuestProfile
    {
        /** @var BrowserSession $session */
        $session = $request->user('guest_session');
        $profile = $session->activeProfile ?? throw new ApiException(409, 'NO_PROFILE_SELECTED', 'Pilih atau buat profil tamu terlebih dahulu.');

        $expected = $request->header('X-Guest-Profile');
        if ($expected !== null && ! hash_equals($profile->id, (string) $expected)) {
            throw new ApiException(409, 'PROFILE_CHANGED', 'Profil tamu diganti di tab lain. Muat ulang halaman untuk melanjutkan.');
        }

        if ($profile->isBlocked()) {
            throw new ApiException(403, 'PROFILE_BLOCKED', 'Profil ini dinonaktifkan oleh pengelola undangan.');
        }

        return $profile;
    }
}
