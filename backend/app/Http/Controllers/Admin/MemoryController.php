<?php

namespace App\Http\Controllers\Admin;

use App\Admin\MemoryDirectory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\MemoryFilters;
use App\Jobs\BuildMemoryExport;
use App\Memory\MediaResponse;
use App\Models\Memory;
use App\Models\MemoryExport;
use App\Support\Audit;
use App\Support\Csv;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** Ucapan / Voice Note / Video pages. Lists carry metadata only; media load on demand through authorized URLs. */
class MemoryController extends Controller
{
    public function index(MemoryFilters $request, string $kind): Response
    {
        $page = MemoryDirectory::query($kind, $request->validated(), $request->utcRange())->paginate($request->perPage())->withQueryString();

        return Inertia::render('memories/index', [
            'kind' => $kind,
            'memories' => $page->through(fn (Memory $m) => MemoryDirectory::row($m)),
            'filters' => $request->filters(),
            'summary' => MemoryDirectory::summary(),
            'exports' => MemoryExport::with('user:id,name')->whereIn('kind', [$kind, 'all'])->latest()->limit(8)->get()->map(fn (MemoryExport $e) => [
                'id' => $e->id, 'kind' => $e->kind, 'status' => $e->status, 'fileCount' => $e->file_count, 'bytes' => $e->bytes, 'error' => $e->error,
                'requestedBy' => $e->user->name, 'createdAt' => $e->created_at->toIso8601ZuluString(),
                'expiresAt' => $e->expires_at?->toIso8601ZuluString(), 'selection' => isset($e->scope['ids']) ? count($e->scope['ids']) : null,
            ]),
            'maxSelected' => (int) config('wedding.memories.exports.max_selected'),
        ]);
    }

    /** Inline playback (Range supported) or download with a friendly, sanitized name. */
    public function media(Request $request, Memory $memory): BinaryFileResponse
    {
        abort_if($memory->kind === 'text' || $memory->activeVersion === null, 404);
        $download = $request->boolean('download');
        $name = MediaResponse::filename($memory->kind, $memory->guestProfile, 1, $memory->activeVersion);
        if ($download) {
            Audit::record('admin.memory_downloaded', $request->user(), $memory, ['kind' => $memory->kind]);
        }

        return MediaResponse::make($memory->activeVersion, $download, $name);
    }

    public function flag(Request $request, Memory $memory, string $flag): RedirectResponse
    {
        $column = ['read' => 'read_at', 'favorite' => 'favorite_at', 'flagged' => 'flagged_at', 'hidden' => 'hidden_at'][$flag];
        $on = $request->boolean('value');
        $memory->forceFill([$column => $on ? now() : null])->save();
        if ($flag === 'flagged') {
            Audit::record('admin.memory_flagged', $request->user(), $memory, ['flagged' => $on]);
        }
        if ($flag === 'hidden') {
            Audit::record('admin.wish_visibility', $request->user(), $memory, ['hidden' => $on]);
        }

        return back();
    }

    public function markRead(Request $request): RedirectResponse
    {
        $ids = $this->ids($request);
        Memory::whereIn('id', $ids)->whereNull('read_at')->update(['read_at' => now()]);
        Inertia::flash('toast', ['type' => 'success', 'message' => count($ids).' kenangan ditandai sudah dibaca.']);

        return back();
    }

    /** Queues a ZIP for the selected items or for everything matching the current filters. */
    public function exportStore(MemoryFilters $request, string $kind): RedirectResponse
    {
        [$from, $to] = $request->utcRange();
        $scope = $request->has('ids')
            ? ['ids' => $this->ids($request)]
            : ['filters' => $request->filters(), 'range' => [$from?->toIso8601String(), $to?->toIso8601String()]];
        $user = $request->user();
        $export = DB::transaction(function () use ($scope, $user, $kind) {
            MemoryExport::lockAdmission();
            $active = MemoryExport::whereIn('status', ['queued', 'running'])->count();
            if ($active >= (int) config('wedding.memories.exports.max_active')) {
                throw ValidationException::withMessages(['export' => 'Masih ada ZIP lain yang sedang dibuat. Tunggu sampai selesai lalu coba lagi.']);
            }

            $export = MemoryExport::forceCreate(['user_id' => $user->id, 'kind' => $kind, 'scope' => $scope, 'status' => 'queued']);
            Audit::record('admin.memory_export_requested', $user, $export, ['kind' => $kind, 'selected' => isset($scope['ids']) ? count($scope['ids']) : null, 'filters' => $scope['filters'] ?? null]);

            return $export;
        }, 3);

        try {
            BuildMemoryExport::dispatch($export->id);
        } catch (Throwable $e) {
            $message = 'Permintaan ZIP belum bisa masuk antrean. Coba lagi.';
            MemoryExport::whereKey($export->id)->where('status', 'queued')->update(['status' => 'failed', 'finished_at' => now(), 'error' => $message]);
            Log::error('memories.export_queue_failed', ['export' => $export->id, 'error' => $e::class]);

            throw ValidationException::withMessages(['export' => $message]);
        }
        Inertia::flash('toast', ['type' => 'success', 'message' => 'ZIP sedang dibuat. Tautan unduhan muncul di daftar "Unduhan ZIP" bila sudah siap.']);

        return back();
    }

    public function exportDownload(Request $request, MemoryExport $export): BinaryFileResponse
    {
        abort_unless($export->status === 'ready' && $export->storage_key && $export->expires_at?->isFuture(), 404);
        $path = Storage::disk(config('wedding.memories.disk'))->path($export->storage_key);
        abort_unless(is_file($path), 404);
        Audit::record('admin.memory_export_downloaded', $request->user(), $export, ['kind' => $export->kind, 'files' => $export->file_count]);
        $names = ['text' => 'ucapan', 'audio' => 'voice-note', 'video' => 'video', 'all' => 'semua-kenangan'];

        return response()->download($path, 'jalan-berdua_'.$names[$export->kind].'_'.$export->created_at->setTimezone(config('wedding.display_timezone'))->format('Y-m-d_Hi').'.zip', [
            'Content-Type' => 'application/zip', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Written wishes as CSV (formula-injection safe), honouring the current filters. */
    public function textExport(MemoryFilters $request): StreamedResponse
    {
        Audit::record('admin.export', $request->user(), null, ['type' => 'memories_text', 'filters' => $request->filters()]);
        $tz = config('wedding.display_timezone');
        $rows = MemoryDirectory::query('text', $request->validated(), $request->utcRange())->lazy(500)->map(fn (Memory $m) => [
            $m->id, $m->guest_profile_id, $m->getAttribute('display_name'), $m->getAttribute('body'), $m->getAttribute('version_no'),
            CarbonImmutable::parse($m->getAttribute('submitted_at'), 'UTC')->setTimezone($tz)->format('Y-m-d H:i'),
            $m->read_at ? 'sudah' : 'belum', $m->favorite_at ? 'ya' : 'tidak', $m->getAttribute('is_demo') ? 'demo' : 'nyata',
        ]);

        return Csv::download(Csv::filename('ucapan'), ['Memory ID', 'Guest ID', 'Nama (diisi tamu)', 'Ucapan', 'Versi', 'Dikirim (WIB)', 'Dibaca', 'Favorit', 'Sumber data'], $rows, $request->delimiter());
    }

    /** @return list<string> */
    private function ids(Request $request): array
    {
        $max = (int) config('wedding.memories.exports.max_selected');
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', "max:{$max}"],
            'ids.*' => ['string', 'size:26', Rule::exists('memories', 'id')],
        ], ['ids.max' => "Maksimal {$max} kenangan per unduhan pilihan.", 'ids.*' => 'Pilihan tidak valid.']);

        return array_values(array_unique($data['ids']));
    }
}
