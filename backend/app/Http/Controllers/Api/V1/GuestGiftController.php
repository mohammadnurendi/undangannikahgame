<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Gift\GatewayUnavailable;
use App\Gift\GiftLedger;
use App\Http\Controllers\Controller;
use App\Models\BrowserSession;
use App\Models\Gift;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/** Gifts of the caller's active profile. Amount, order id and status always come from the server. */
class GuestGiftController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return new JsonResponse(['data' => GiftLedger::state(MeController::activeProfile($request))]);
    }

    /** Static QRIS image from the private disk; no-cache so a replaced file reaches guests at once. */
    public function qris(): Response
    {
        abort_unless(GiftLedger::qrisOpen(), 404);
        $qris = config('wedding.gifts.qris');

        return Storage::disk($qris['disk'])->response($qris['path'], null, [
            'Content-Disposition' => 'inline', // no filename here: it would override the game's download="…" name
            'Cache-Control' => 'private, no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function storeGateway(Request $request, GiftLedger $ledger): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        $data = $request->validate([
            'amount' => ['required', 'integer'],
            'anonymous' => ['required', 'boolean'],
        ], self::messages());
        $gift = $ledger->createGateway($profile, $this->session($request), (int) $data['amount'], (bool) $data['anonymous'], $this->key($request));

        return new JsonResponse(['data' => GiftLedger::guestView($gift)], $gift->wasRecentlyCreated ? 201 : 200);
    }

    public function storeManual(Request $request, GiftLedger $ledger): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        foreach (['senderName', 'reference'] as $field) {
            $request->merge([$field => self::clean($request->input($field))]);
        }
        $data = $request->validate([
            'amount' => ['required', 'integer'],
            'anonymous' => ['required', 'boolean'],
            'senderName' => ['nullable', 'string', 'max:80'],
            'reference' => ['nullable', 'string', 'max:80'],
            'transferredAt' => ['nullable', 'date', 'after:-1 year', 'before:+10 minutes'],
            'proof' => ['nullable', 'file'],
        ], [
            ...self::messages(),
            'senderName.*' => 'Nama pengirim maksimal 80 karakter.',
            'reference.*' => 'Catatan/referensi maksimal 80 karakter.',
            'transferredAt.*' => 'Waktu transfer tidak valid.',
            'proof.*' => 'Bukti transfer tidak terkirim dengan benar. Coba lagi.',
        ]);
        $gift = $ledger->claimManual($profile, $this->session($request), [
            'amount' => (int) $data['amount'],
            'anonymous' => (bool) $data['anonymous'],
            'senderName' => $data['senderName'] ?? null,
            'reference' => $data['reference'] ?? null,
            'transferredAt' => isset($data['transferredAt']) ? Carbon::parse($data['transferredAt'])->utc() : null,
        ], $request->file('proof'), $this->key($request));

        return new JsonResponse(['data' => GiftLedger::guestView($gift)], $gift->wasRecentlyCreated ? 201 : 200);
    }

    /** Status after returning from checkout: re-checked with the provider (never from the redirect itself). */
    public function show(Request $request, GiftLedger $ledger, string $gift): JsonResponse
    {
        $profile = MeController::activeProfile($request);
        $model = Gift::where('guest_profile_id', $profile->id)->whereKey($gift)->firstOrFail();

        $recentlyChecked = $model->status_checked_at?->gt(now()->subSeconds(15)) ?? false;
        if ($model->source === 'gateway' && $model->status === 'pending' && ! $recentlyChecked) {
            try {
                $model = $ledger->sync($model, 'guest');
            } catch (GatewayUnavailable $e) {
                // The current state is still correct; the scheduler and notifications will catch up.
                Log::info('gift.status_check_deferred', ['gift' => $model->id, 'error' => $e->getMessage()]);
            }
        }

        return new JsonResponse(['data' => GiftLedger::guestView($model)]);
    }

    /** @return array<string, string> */
    private static function messages(): array
    {
        return [
            'amount.required' => 'Isi nominal hadiah.',
            'amount.integer' => 'Nominal harus angka rupiah tanpa desimal.',
            'anonymous.*' => 'Pilihan anonim tidak valid.',
        ];
    }

    private static function clean(mixed $value): mixed
    {
        if (! is_string($value)) {
            return $value;
        }
        $text = trim((string) preg_replace('/\s+/u', ' ', (string) preg_replace('/\p{C}/u', '', $value)));

        return $text === '' ? null : $text;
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
