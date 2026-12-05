<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Memory\MediaResponse;
use App\Memory\MemoryStore;
use App\Models\BrowserSession;
use App\Models\Memory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Memories of the caller's active profile. Ownership always comes from the guest session. */
class GuestMemoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return new JsonResponse(['data' => MemoryStore::state(MeController::activeProfile($request))]);
    }

    public function storeText(Request $request, MemoryStore $store): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        $request->merge(['text' => self::cleanText($request->input('text'))]);
        $data = $request->validate([
            'text' => ['required', 'string'],
            'consent' => ['accepted'],
            'public' => ['sometimes', 'boolean'],
        ], [
            'text.required' => 'Tulis ucapan terlebih dahulu.',
            'text.*' => 'Ucapan tidak valid.',
            'consent.accepted' => 'Centang persetujuan penyimpanan terlebih dahulu.',
        ]);

        return new JsonResponse(['data' => $store->submitText($profile, $this->session($request), $data['text'], $this->key($request), $request->boolean('public'))]);
    }

    public function storeMedia(Request $request, MemoryStore $store, string $kind): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        $request->validate([
            'file' => ['required', 'file'],
            'consent' => ['accepted'],
        ], [
            'file.*' => 'Rekaman tidak terkirim dengan benar. Coba lagi.',
            'consent.accepted' => 'Centang persetujuan penyimpanan terlebih dahulu.',
        ]);

        return new JsonResponse(['data' => $store->submitMedia($profile, $this->session($request), $kind, $request->file('file'), $this->key($request))]);
    }

    /** The guest can replay their own active recording (and nobody else's). */
    public function media(Request $request, string $kind): BinaryFileResponse
    {
        $profile = MeController::activeProfile($request);
        $memory = Memory::with('activeVersion')->where('guest_profile_id', $profile->id)->where('kind', $kind)->first();
        $version = $memory?->activeVersion;
        abort_unless($version !== null && $request->query('v') === $version->id, 404);

        return MediaResponse::make($version);
    }

    /** Plain text only: line breaks kept, control/format characters removed, never interpreted as HTML. */
    private static function cleanText(mixed $value): mixed
    {
        if (! is_string($value)) {
            return $value;
        }
        $text = str_replace(["\r\n", "\r"], "\n", $value);
        $text = (string) preg_replace('/[^\P{C}\n\t]/u', '', $text);
        $text = (string) preg_replace("/\n{3,}/", "\n\n", $text);

        return trim($text);
    }

    private function key(Request $request): string
    {
        $key = $request->header('Idempotency-Key');
        if (! is_string($key) || ! preg_match('/^[A-Za-z0-9_-]{8,64}$/', $key)) {
            throw new ApiException(422, 'IDEMPOTENCY_KEY_REQUIRED', 'Kiriman tidak lengkap. Muat ulang halaman lalu coba lagi.');
        }

        return $key;
    }

    private function session(Request $request): BrowserSession
    {
        /** @var BrowserSession */
        return $request->user('guest_session');
    }
}
