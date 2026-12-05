<?php

namespace App\Http\Controllers\Api\V1;

use App\Content\ContentStore;
use App\Http\Controllers\Controller;
use App\Models\ContentAsset;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Published invitation content for the static game. content/published.js is loaded after the built-in data files and
 * before the engine; sections never published are absent, so the game keeps its built-in content.
 * A valid admin preview cookie (path /api/v1/content) shows drafts instead, never cached.
 */
class ContentController extends Controller
{
    public const PREVIEW_COOKIE = 'jb_preview';

    public function script(Request $request): Response
    {
        $preview = ContentStore::previewAllowed(self::token($request));
        $payload = ContentStore::payload($preview);
        $etag = '"'.$payload['etag'].'"';
        $headers = [
            'Content-Type' => 'text/javascript; charset=utf-8',
            'X-Content-Type-Options' => 'nosniff',
            'Vary' => 'Cookie',
            'Cache-Control' => $preview ? 'no-store, private' : 'no-cache',
        ];
        if (! $preview) {
            $headers['ETag'] = $etag;
            if ($request->headers->get('If-None-Match') === $etag) {
                return new Response('', 304, $headers);
            }
        }
        // JSON as a JS literal: hex-escaped so no content can close a tag or break out of the expression.
        $json = json_encode($payload['content'], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        return new Response('window.WEDDING_CONTENT='.$json.';', 200, $headers);
    }

    /** Assets of published content are public and immutable; draft-only assets need a valid preview. */
    public function asset(Request $request, ContentAsset $asset): BinaryFileResponse
    {
        $public = in_array($asset->id, ContentStore::payload()['assets'], true);
        $preview = ! $public && ContentStore::previewAllowed(self::token($request))
            && in_array($asset->id, ContentStore::payload(true)['assets'], true);
        abort_unless($public || $preview, 404);

        // BinaryFileResponse answers Range requests (Safari needs them for audio). It marks itself public in its
        // constructor, so Cache-Control is set afterwards: a draft asset must never land in a shared cache.
        $response = response()->file(Storage::disk((string) config('wedding.content.disk'))->path($asset->storage_key), [
            'Content-Type' => $asset->mime,
            'X-Content-Type-Options' => 'nosniff',
        ]);
        $response->headers->set('Cache-Control', $public ? 'public, max-age=31536000, immutable' : 'no-store, private');

        return $response;
    }

    private static function token(Request $request): ?string
    {
        $value = $request->cookie(self::PREVIEW_COOKIE);

        return is_string($value) ? $value : null;
    }

    public function exitPreview(): RedirectResponse
    {
        return redirect('/')->withCookie(Cookie::forget(self::PREVIEW_COOKIE, '/api/v1/content'));
    }
}
