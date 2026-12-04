<?php

namespace App\Http\Controllers\Api\V1;

use App\Guest\GuestSessions;
use App\Http\Controllers\Controller;
use App\Http\Resources\GuestProfileResource;
use App\Support\WeddingSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** POST /api/v1/session — resume the guest session from its cookie, or start a new one. */
class GuestSessionController extends Controller
{
    public function store(Request $request, GuestSessions $sessions): JsonResponse
    {
        $session = $sessions->fromRequest($request);
        $token = $session ? $sessions->rawToken($request) : null;
        $created = $session === null;

        if ($created) {
            [$session, $token] = $sessions->start();
        }

        $profiles = $session->profiles()->get();
        $max = WeddingSettings::int('guest.max_profiles');

        return (new JsonResponse(['data' => [
            'csrfToken' => $sessions->csrfToken($token),
            'resumed' => ! $created,
            'activeProfileId' => $session->active_profile_id,
            'profiles' => GuestProfileResource::collection($profiles)->resolve(),
            'maxProfiles' => $max,
            'remainingProfiles' => max(0, $max - $session->profiles_created),
            'expiresAt' => $session->expires_at->toIso8601ZuluString(),
            // Public site key only; null while Turnstile is not configured.
            'turnstileSiteKey' => config('wedding.turnstile.secret_key') !== '' ? (config('wedding.turnstile.site_key') ?: null) : null,
        ]], $created ? 201 : 200, ['Cache-Control' => 'no-store']))
            ->withCookie($sessions->cookie($token, $session->expires_at));
    }
}
