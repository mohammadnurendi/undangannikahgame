<?php

namespace App\Admin;

use App\Http\Requests\Admin\ListFilters;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Support\WeddingSettings;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * One query for the memories list, its count, bulk downloads "by filter" and the text CSV,
 * so what an admin sees is exactly what is exported. Media files are never touched here.
 */
class MemoryDirectory
{
    /**
     * @param  array<string, mixed>  $f  validated filters
     * @param  array{0: CarbonImmutable|null, 1: CarbonImmutable|null}  $range
     * @return Builder<Memory>
     */
    public static function query(string $kind, array $f, array $range): Builder
    {
        $query = Memory::query()
            ->join('memory_versions as v', 'v.id', '=', 'memories.active_version_id')
            ->join('guest_profiles as p', 'p.id', '=', 'memories.guest_profile_id')
            ->join('browser_sessions as s', 's.id', '=', 'p.browser_session_id')
            ->select([
                'memories.*', 'p.display_name', 'p.avatar', 's.is_demo',
                'v.version_no', 'v.body', 'v.mime', 'v.bytes', 'v.duration_ms', 'v.width', 'v.height', 'v.created_at as submitted_at',
            ]);

        if ($kind !== 'all') {
            $query->where('memories.kind', $kind);
        }

        if ($q = trim((string) ($f['q'] ?? ''))) {
            $query->where(function (Builder $w) use ($q) {
                $w->where('p.name_key', 'like', ListFilters::like(GuestProfile::nameKey($q)));
                if (preg_match('/^[0-9a-z]{4,26}$/i', $q)) {
                    $w->orWhere('p.id', 'like', strtolower($q).'%');
                }
            });
        }
        match ($f['read'] ?? null) {
            'unread' => $query->whereNull('memories.read_at'),
            'read' => $query->whereNotNull('memories.read_at'),
            default => null,
        };
        ! empty($f['favorite']) && $query->whereNotNull('memories.favorite_at');
        ! empty($f['flagged']) && $query->whereNotNull('memories.flagged_at');
        match ($f['status'] ?? null) {
            'first' => $query->where('v.version_no', 1),
            'revised' => $query->where('v.version_no', '>', 1),
            default => null,
        };
        isset($f['source']) && $query->where('s.is_demo', $f['source'] === 'demo');
        [$from, $to] = $range;
        $from && $query->where('memories.last_submitted_at', '>=', $from);
        $to && $query->where('memories.last_submitted_at', '<', $to);

        return match ($f['sort'] ?? 'newest') {
            'oldest' => $query->orderBy('memories.last_submitted_at')->orderBy('memories.id'),
            'name' => $query->orderBy('p.name_key')->orderBy('memories.id'),
            default => $query->orderByDesc('memories.last_submitted_at')->orderByDesc('memories.id'),
        };
    }

    /** @return array<string, mixed> */
    public static function row(Memory $m): array
    {
        return [
            'id' => $m->id,
            'profileId' => $m->guest_profile_id,
            'displayName' => $m->getAttribute('display_name'),
            'avatar' => $m->getAttribute('avatar'),
            'isDemo' => (bool) $m->getAttribute('is_demo'),
            'version' => (int) $m->getAttribute('version_no'),
            'remaining' => max(0, (int) config('wedding.memories.max_successful_per_kind') - $m->successful_count),
            'text' => $m->getAttribute('body'),
            'mime' => $m->getAttribute('mime'),
            'bytes' => (int) $m->getAttribute('bytes'),
            'durationMs' => $m->getAttribute('duration_ms') === null ? null : (int) $m->getAttribute('duration_ms'),
            'width' => $m->getAttribute('width'),
            'height' => $m->getAttribute('height'),
            'submittedAt' => CarbonImmutable::parse($m->getAttribute('submitted_at'), 'UTC')->toIso8601ZuluString(),
            'read' => $m->read_at !== null,
            'favorite' => $m->favorite_at !== null,
            'flagged' => $m->flagged_at !== null,
            'public' => $m->public_at !== null,
            'hidden' => $m->hidden_at !== null,
        ];
    }

    /** @return array<string, mixed> overview figures, aggregate SQL only */
    public static function summary(): array
    {
        $counts = DB::table('memories')->whereNotNull('active_version_id')->groupBy('kind')
            ->selectRaw('kind, COUNT(*) AS total, SUM(read_at IS NULL) AS unread')->get()->keyBy('kind');
        $used = (int) DB::table('memory_versions')->where('status', 'active')->whereNotNull('storage_key')->sum('bytes');

        return [
            'text' => (int) ($counts['text']->total ?? 0),
            'audio' => (int) ($counts['audio']->total ?? 0),
            'video' => (int) ($counts['video']->total ?? 0),
            'unread' => (int) $counts->sum('unread'),
            'storageBytes' => $used,
            'storageLimitBytes' => WeddingSettings::int('memories.storage_limit_mb') * 1024 * 1024,
        ];
    }
}
