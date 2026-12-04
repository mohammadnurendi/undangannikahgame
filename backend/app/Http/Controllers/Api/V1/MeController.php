<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Guest\GuestProfileRequest;
use App\Http\Resources\GuestProfileResource;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use Illuminate\Http\Request;

/** The currently selected profile of the caller's own guest session. */
class MeController extends Controller
{
    public function show(Request $request): GuestProfileResource
    {
        return new GuestProfileResource($this->activeProfile($request));
    }

    public function update(GuestProfileRequest $request): GuestProfileResource
    {
        $profile = $this->activeProfile($request);
        $profile->update(array_filter([
            'display_name' => $request->validated('displayName'),
            'avatar' => $request->validated('avatar'),
        ], fn ($value) => $value !== null));

        return new GuestProfileResource($profile);
    }

    private function activeProfile(Request $request): GuestProfile
    {
        /** @var BrowserSession $session */
        $session = $request->user('guest_session');

        return $session->activeProfile ?? throw new ApiException(409, 'NO_PROFILE_SELECTED', 'Pilih atau buat profil tamu terlebih dahulu.');
    }
}
