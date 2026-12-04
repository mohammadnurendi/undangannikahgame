<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Rsvp\SaveRsvp;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\RsvpRequest;
use App\Http\Resources\RsvpResource;
use App\Models\Rsvp;
use App\Support\WeddingSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** RSVP of the caller's active profile. Ownership always comes from the guest session. */
class GuestRsvpController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        $rsvp = Rsvp::where('guest_profile_id', $profile->id)->first();

        return new JsonResponse([
            'data' => $rsvp ? (new RsvpResource($rsvp))->resolve() : null,
            'meta' => ['enabled' => (bool) WeddingSettings::get('rsvp.enabled'), 'maxPartySize' => WeddingSettings::int('rsvp.max_party_size')],
        ]);
    }

    /** Idempotent upsert: always 200, whether the RSVP was created or updated. */
    public function update(RsvpRequest $request, SaveRsvp $save): JsonResponse
    {
        if (! WeddingSettings::get('rsvp.enabled')) {
            throw new ApiException(409, 'RSVP_CLOSED', 'Konfirmasi kehadiran sedang ditutup oleh pengelola undangan.');
        }
        $profile = MeController::activeProfile($request);

        return (new RsvpResource($save->handle($profile, $request->rsvpData(), $request->user('guest_session'))['rsvp']))->response()->setStatusCode(200);
    }
}
