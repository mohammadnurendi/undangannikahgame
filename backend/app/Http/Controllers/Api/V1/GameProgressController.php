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
        $input = $request->validate(
            ['station' => ['required', 'string', Rule::in(GameProgress::STATIONS)], 'run' => ['nullable', 'integer', 'min:1', 'max:65535']],
            ['station.*' => 'Pos tidak dikenal.', 'run.*' => 'Nomor perjalanan tidak valid.'],
        );
        $run = isset($input['run']) ? (int) $input['run'] : null;

        return new JsonResponse(['data' => $progress->visit(MeController::activeProfile($request), $input['station'], $this->session($request), $run)]);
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
