<?php

namespace App\Http\Controllers\Api\V1;

use App\Guest\GameProgress;
use App\Http\Controllers\Controller;
use App\Models\BrowserSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Journey progress of the caller's active profile. Event-based: one request per station visit, never per frame. */
class GameProgressController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return new JsonResponse(['data' => GameProgress::state(MeController::activeProfile($request))]);
    }

    public function visit(Request $request, GameProgress $progress): JsonResponse
    {
        $station = $request->validate(
            ['station' => ['required', 'string', Rule::in(GameProgress::STATIONS)]],
            ['station.*' => 'Pos tidak dikenal.'],
        )['station'];

        return new JsonResponse(['data' => $progress->visit(MeController::activeProfile($request), $station, $this->session($request))]);
    }

    public function intro(Request $request, GameProgress $progress): JsonResponse
    {
        return new JsonResponse(['data' => $progress->markIntroSeen(MeController::activeProfile($request))]);
    }

    public function replay(Request $request, GameProgress $progress): JsonResponse
    {
        return new JsonResponse(['data' => $progress->replay(MeController::activeProfile($request), $this->session($request))]);
    }

    private function session(Request $request): BrowserSession
    {
        /** @var BrowserSession */
        return $request->user('guest_session');
    }
}
