<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Guest\CreateGuestProfile;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Guest\GuestProfileRequest;
use App\Http\Resources\GuestProfileResource;
use App\Models\BrowserSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Guest profiles are always looked up through the caller's own session relation,
 * so another session's profile ID behaves exactly like a non-existent one (404).
 */
class GuestProfileController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return GuestProfileResource::collection($this->session($request)->profiles()->get());
    }

    public function store(GuestProfileRequest $request, CreateGuestProfile $create): JsonResponse
    {
        $profile = $create->handle($this->session($request), $request->validated('displayName'), $request->validated('avatar'));

        return (new GuestProfileResource($profile))->response()->setStatusCode(201);
    }

    public function select(Request $request, string $profile): GuestProfileResource
    {
        $session = $this->session($request);
        $found = $session->profiles()->whereKey($profile)->firstOrFail();
        if ($found->isBlocked()) {
            throw new ApiException(403, 'PROFILE_BLOCKED', 'Profil ini dinonaktifkan oleh pengelola undangan.');
        }
        $session->forceFill(['active_profile_id' => $found->getKey()])->save();

        return new GuestProfileResource($found);
    }

    private function session(Request $request): BrowserSession
    {
        /** @var BrowserSession */
        return $request->user('guest_session');
    }
}
