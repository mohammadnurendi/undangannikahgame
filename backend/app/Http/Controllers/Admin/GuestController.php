<?php

namespace App\Http\Controllers\Admin;

use App\Admin\GiftDirectory;
use App\Admin\GuestDirectory;
use App\Guest\GameProgress;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\GuestFilters;
use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Support\Audit;
use App\Support\Csv;
use App\Support\WeddingSettings;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class GuestController extends Controller
{
    public function index(GuestFilters $request): Response
    {
        $page = GuestDirectory::query($request)->paginate($request->perPage())->withQueryString();

        return Inertia::render('guests/index', [
            'guests' => $page->through(fn (GuestProfile $p) => GuestDirectory::row($p)),
            'filters' => $request->filters(),
        ]);
    }

    public function show(GuestProfile $profile): Response
    {
        $profile->load(['browserSession', 'rsvp.history']);
        $session = $profile->browserSession;
        $siblings = $session->profiles()->get(['id', 'display_name', 'avatar', 'blocked_at', 'created_at']);
        $sameName = GuestProfile::where('name_key', $profile->name_key)->where('browser_session_id', '!=', $session->id)->count();
        $activity = AuditLog::where(fn ($q) => $q->where('target_id', $profile->id)->orWhere(fn ($w) => $w->where('actor_type', 'guest')->where('actor_id', $session->id)))
            ->latest('id')->limit(30)->get(['id', 'actor_type', 'actor_id', 'action', 'target_id', 'metadata', 'created_at']);

        return Inertia::render('guests/show', [
            'profile' => [
                'id' => $profile->id,
                'displayName' => $profile->display_name,
                'avatar' => $profile->avatar,
                'createdAt' => $profile->created_at->toIso8601ZuluString(),
                'updatedAt' => $profile->updated_at->toIso8601ZuluString(),
                'lastSeenAt' => $profile->last_seen_at?->toIso8601ZuluString(),
                'blockedAt' => $profile->blocked_at?->toIso8601ZuluString(),
                'blockReason' => $profile->block_reason,
                'sameNameInOtherSessions' => $sameName,
            ],
            // Safe session facts only: never token or hash.
            'session' => [
                'id' => $session->id,
                'createdAt' => $session->created_at->toIso8601ZuluString(),
                'lastSeenAt' => $session->last_seen_at->toIso8601ZuluString(),
                'expiresAt' => $session->expires_at->toIso8601ZuluString(),
                'blockedAt' => $session->blocked_at?->toIso8601ZuluString(),
                'blockReason' => $session->block_reason,
                'isDemo' => $session->is_demo,
                'profilesCreated' => $session->profiles_created,
                'profiles' => $siblings->map(fn (GuestProfile $p) => [
                    'id' => $p->id, 'displayName' => $p->display_name, 'avatar' => $p->avatar,
                    'blocked' => $p->blocked_at !== null, 'isCurrent' => $p->id === $profile->id,
                ]),
            ],
            'rsvp' => $profile->rsvp ? [
                'name' => $profile->rsvp->respondent_name,
                'status' => $profile->rsvp->status,
                'partySize' => $profile->rsvp->party_size,
                'lastUpdatedBy' => $profile->rsvp->last_updated_by,
                'createdAt' => $profile->rsvp->created_at->toIso8601ZuluString(),
                'updatedAt' => $profile->rsvp->updated_at->toIso8601ZuluString(),
                'history' => $profile->rsvp->history->map(fn ($h) => [
                    'id' => $h->id, 'actorType' => $h->actor_type, 'name' => $h->respondent_name,
                    'status' => $h->status, 'partySize' => $h->party_size, 'createdAt' => $h->created_at->toIso8601ZuluString(),
                ]),
            ] : null,
            'maxPartySize' => WeddingSettings::int('rsvp.max_party_size'),
            'journey' => self::journey($profile),
            'memories' => self::memories($profile),
            // Anonymous gifts are never listed on the guest's page.
            'gifts' => GiftDirectory::forProfile($profile->id),
            'activity' => $activity->map(fn (AuditLog $a) => [
                'id' => $a->id, 'actorType' => $a->actor_type, 'action' => $a->action,
                'status' => $a->metadata['to']['status'] ?? null, 'createdAt' => $a->created_at->toIso8601ZuluString(),
            ]),
        ]);
    }

    public function export(GuestFilters $request): StreamedResponse
    {
        Audit::record('admin.export', $request->user(), null, ['type' => 'guests', 'filters' => $request->filters()]);
        $rows = GuestDirectory::query($request)->lazy(500)->map(function (GuestProfile $p) {
            $r = GuestDirectory::row($p);

            return [$r['id'], $r['displayName'], $r['avatar'] === 'female' ? 'Perempuan' : 'Laki-laki', self::wib($r['createdAt']), self::wib($r['lastSeenAt']),
                $r['profileBlocked'] || $r['sessionBlocked'] ? 'diblokir' : 'aktif', RsvpController::LABELS[$r['rsvpStatus']] ?? 'Belum RSVP', $r['rsvpPartySize'],
                $r['stationsVisited'].'/'.count(GameProgress::STATIONS), self::wib($r['gameCompletedAt']),
                $r['possibleDuplicate'], $r['isDemo'] ? 'demo' : 'nyata', $r['sessionId']];
        });

        return Csv::download(Csv::filename('tamu'), ['Guest ID', 'Nama (diisi tamu)', 'Karakter', 'Dibuat (WIB)', 'Terakhir aktif (WIB)', 'Status profil', 'Status RSVP', 'Jumlah orang', 'Pos (perjalanan saat ini)', 'Pertama selesai (WIB)', 'Kemungkinan duplikat', 'Sumber data', 'ID sesi browser'], $rows, $request->delimiter());
    }

    /**
     * Active memories of this profile with the revision quota; media play through the authorized admin URL.
     *
     * @return array<string, mixed>
     */
    private static function memories(GuestProfile $profile): array
    {
        $max = (int) config('wedding.memories.max_successful_per_kind');
        $memories = Memory::with('activeVersion')->where('guest_profile_id', $profile->id)->get()->keyBy('kind');

        return collect(Memory::KINDS)->mapWithKeys(function (string $kind) use ($memories, $max) {
            $memory = $memories[$kind] ?? null;
            $version = $memory?->activeVersion;

            return [$kind => [
                'id' => $memory?->id,
                'used' => $memory->successful_count ?? 0,
                'remaining' => max(0, $max - ($memory->successful_count ?? 0)),
                'pending' => $memory?->pending_key !== null,
                'read' => $memory?->read_at !== null,
                'active' => $version === null ? null : [
                    'version' => $version->version_no, 'text' => $version->body, 'mime' => $version->mime, 'bytes' => $version->bytes,
                    'durationMs' => $version->duration_ms, 'submittedAt' => $version->created_at->toIso8601ZuluString(),
                ],
            ]];
        })->all();
    }

    /**
     * Journey facts for the detail page: current run per station, plus first start/completion.
     *
     * @return array<string, mixed>
     */
    private static function journey(GuestProfile $profile): array
    {
        $visits = DB::table('station_visits')->where('guest_profile_id', $profile->id)->where('game_run', $profile->game_run)->pluck('created_at', 'station');

        return [
            'run' => $profile->game_run,
            'stationsVisited' => $profile->stations_visited,
            'introSeenAt' => $profile->intro_seen_at?->toIso8601ZuluString(),
            'startedAt' => $profile->game_started_at?->toIso8601ZuluString(),
            'completedAt' => $profile->game_completed_at?->toIso8601ZuluString(),
            'stations' => array_map(fn (string $station) => [
                'id' => $station,
                'visitedAt' => isset($visits[$station]) ? now()->parse($visits[$station], 'UTC')->toIso8601ZuluString() : null,
            ], GameProgress::STATIONS),
        ];
    }

    public static function wib(?string $iso): string
    {
        return $iso ? now()->parse($iso)->setTimezone(config('wedding.display_timezone'))->format('Y-m-d H:i') : '';
    }
}
