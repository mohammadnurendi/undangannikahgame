<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Memory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

/**
 * "Doa-doa Baik": public text wishes, newest first, 10 per page. Only wishes whose author consented to
 * publication, not hidden by an admin, from profiles that are not blocked. Returns name, avatar, text and time
 * only: no ids, RSVP, gifts, sessions or voice/video (those stay private).
 */
class WishesController extends Controller
{
    public function index(): JsonResponse
    {
        $page = Memory::query()
            ->where('kind', 'text')->whereNull('hidden_at')->whereNotNull('public_at')->whereNotNull('active_version_id')
            ->whereHas('guestProfile', fn (Builder $profile) => $profile->whereNull('blocked_at'))
            ->with(['guestProfile:id,display_name,avatar', 'activeVersion:id,body'])
            ->orderByDesc('public_at')->orderByDesc('id')
            ->paginate(10, ['id', 'guest_profile_id', 'active_version_id', 'public_at']);

        return (new JsonResponse([
            'total' => $page->total(),
            'nextPage' => $page->hasMorePages() ? $page->currentPage() + 1 : null,
            'data' => array_map(fn (Memory $m) => [
                'name' => $m->guestProfile?->display_name,
                'avatar' => $m->guestProfile?->avatar,
                'text' => $m->activeVersion?->body,
                'at' => $m->public_at?->toIso8601String(),
            ], $page->items()),
        ]))->header('Cache-Control', 'no-store');
    }
}
