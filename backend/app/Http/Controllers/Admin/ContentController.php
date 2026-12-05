<?php

namespace App\Http\Controllers\Admin;

use App\Content\ContentAssets;
use App\Content\ContentSchema;
use App\Content\ContentStore;
use App\Exceptions\ApiException;
use App\Http\Controllers\Api\V1\ContentController as PublicContent;
use App\Http\Controllers\Controller;
use App\Models\ContentAsset;
use App\Models\ContentRevision;
use App\Models\ContentSection;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Konten Undangan: one schema-driven editor per section with draft, preview, publish and rollback. */
class ContentController extends Controller
{
    public function edit(string $section): Response
    {
        $row = ContentSection::with(['published', 'draft'])->findOrFail($section);
        $current = $row->draft ?? $row->published;
        $data = $current === null ? ContentSchema::defaults($section) : $current->data;
        $admins = User::pluck('name', 'id');
        $assetIds = [...ContentSchema::assetIds($section, $data), ...collect(ContentRevision::where('section', $section)->pluck('data'))
            ->flatMap(fn ($d) => ContentSchema::assetIds($section, $d))->all()];
        $meta = fn (?ContentRevision $r) => $r ? [
            'id' => $r->id, 'version' => $r->version, 'state' => $r->state, 'author' => $admins[$r->author_id] ?? null,
            'publishedBy' => $r->published_by ? $admins[$r->published_by] ?? null : null, 'publishedAt' => $r->published_at?->toIso8601ZuluString(),
            'restoredFrom' => $r->restored_from, 'updatedAt' => $r->updated_at->toIso8601ZuluString(),
        ] : null;

        return Inertia::render('content/edit', [
            'section' => $section,
            'title' => ContentSchema::SECTIONS[$section],
            'sections' => ContentSchema::SECTIONS,
            'fields' => ContentSchema::fields($section),
            'values' => ContentSchema::toForm($section, $data),
            'lockVersion' => $row->lock_version,
            'published' => $meta($row->published),
            'draft' => $meta($row->draft),
            'revisions' => ContentRevision::where('section', $section)->whereIn('state', ['published', 'archived'])
                ->latest('version')->limit(20)->get()->map($meta),
            'assets' => ContentAsset::whereIn('id', array_unique($assetIds))->get()->mapWithKeys(fn (ContentAsset $a) => [$a->id => self::assetView($a)]),
            'limits' => ['image' => config('wedding.content.images'), 'audio' => config('wedding.content.audio'), 'video' => config('wedding.content.video')],
        ]);
    }

    public function saveDraft(Request $request, ContentStore $store, string $section): RedirectResponse
    {
        ['data' => $data, 'lockVersion' => $lock] = $this->input($request);
        $store->saveDraft($request->user(), $section, $data, $lock);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Draf disimpan. Belum tampil ke tamu sampai dipublikasikan.']);

        return back();
    }

    public function discard(Request $request, ContentStore $store, string $section): RedirectResponse
    {
        $store->discardDraft($request->user(), $section, $this->input($request, false)['lockVersion']);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Draf dibuang.']);

        return back();
    }

    public function publish(Request $request, ContentStore $store, string $section): RedirectResponse
    {
        $store->publish($request->user(), $section, $this->input($request, false)['lockVersion']);
        Inertia::flash('toast', ['type' => 'success', 'message' => ContentSchema::SECTIONS[$section].' dipublikasikan dan tampil ke tamu.']);

        return back();
    }

    public function restore(Request $request, ContentStore $store, string $section, ContentRevision $revision): RedirectResponse
    {
        $store->restore($request->user(), $section, $revision, $this->input($request, false)['lockVersion']);
        Inertia::flash('toast', ['type' => 'success', 'message' => "Versi {$revision->version} dipulihkan dan dipublikasikan sebagai versi baru."]);

        return back();
    }

    /** JSON upload used by the editor (fetch). */
    public function upload(Request $request, ContentAssets $assets): JsonResponse
    {
        $data = $request->validate(['file' => ['required', 'file'], 'kind' => ['required', 'in:image,audio,video']], ['file.*' => 'Pilih berkas untuk diunggah.']);
        try {
            $asset = $assets->store($request->user(), $request->file('file'), $data['kind']);
        } catch (ApiException $e) {
            return new JsonResponse(['code' => $e->errorCode, 'message' => $e->getMessage()], $e->status);
        }

        return new JsonResponse(['data' => self::assetView($asset)], 201);
    }

    /** Admin view of any uploaded asset (drafts included). */
    public function asset(ContentAsset $asset): BinaryFileResponse
    {
        $response = response()->file(Storage::disk((string) config('wedding.content.disk'))->path($asset->storage_key), [
            'Content-Type' => $asset->mime, 'X-Content-Type-Options' => 'nosniff',
        ]);
        $response->headers->set('Cache-Control', 'no-store, private'); // after the constructor's setPublic()

        return $response;
    }

    /** Opens the real game with drafts: a short-lived token in an HttpOnly cookie scoped to /api/v1/content. */
    public function preview(Request $request): RedirectResponse
    {
        $token = ContentStore::issuePreviewToken($request->user());
        Audit::record('admin.content_previewed', $request->user());
        $cookie = Cookie::make(PublicContent::PREVIEW_COOKIE, $token, (int) config('wedding.content.preview_minutes'), '/api/v1/content',
            null, (bool) config('session.secure'), true, false, 'lax');

        return redirect('/?pratinjau=1')->withCookie($cookie);
    }

    /** @return array<string, mixed> */
    public static function assetView(ContentAsset $a): array
    {
        return ['id' => $a->id, 'kind' => $a->kind, 'url' => route('content-assets.show', $a), 'name' => $a->original_name, 'bytes' => $a->bytes,
            'width' => $a->width, 'height' => $a->height, 'durationMs' => $a->duration_ms];
    }

    /** @return array{data: array<string, mixed>, lockVersion: int} */
    private function input(Request $request, bool $withData = true): array
    {
        $valid = $request->validate([
            'lockVersion' => ['required', 'integer', 'min:0'],
            'data' => $withData ? ['required', 'array'] : ['exclude'],
        ]);

        return ['data' => $valid['data'] ?? [], 'lockVersion' => (int) $valid['lockVersion']];
    }
}
