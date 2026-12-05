<?php

namespace App\Http\Controllers\Admin;

use App\Admin\MemoryDirectory;
use App\Gift\GiftLedger;
use App\Http\Controllers\Controller;
use App\Models\BrowserSession;
use App\Models\RecipientAccountChange;
use App\Models\Rsvp;
use App\Support\WeddingSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Inertia\Inertia;
use Inertia\Response;

/** Pengaturan: typed, range-limited values. Lowering a limit never edits or deletes stored data. */
class WeddingSettingsController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('wedding-settings', [
            'settings' => WeddingSettings::all(),
            'memoryStorageBytes' => MemoryDirectory::summary()['storageBytes'],
            // Whether a switched-on method can actually open (it also needs server configuration).
            'gifts' => ['gatewayEnvironment' => GiftLedger::provider()?->environment(), 'accountApproved' => RecipientAccountChange::current() !== null],
            'limits' => collect(WeddingSettings::DEFINITIONS)->map(fn ($d) => ['min' => $d['min'], 'max' => $d['max']]),
            // Distributions let the admin see the impact of a lower limit before saving.
            'impact' => [
                'partySizes' => Rsvp::where('status', '!=', 'not_attending')->groupBy('party_size')->orderBy('party_size')
                    ->selectRaw('party_size AS size, COUNT(*) AS n')->pluck('n', 'size'),
                'profilesPerSession' => BrowserSession::where('profiles_created', '>', 0)->groupBy('profiles_created')->orderBy('profiles_created')
                    ->selectRaw('profiles_created AS size, COUNT(*) AS n')->pluck('n', 'size'),
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        // Keys like "rsvp.max_party_size" arrive as nested objects and are flattened back to setting keys.
        $values = Arr::dot($request->validate(WeddingSettings::rules(), [
            '*.integer' => 'Harus berupa angka bulat.',
            '*.min' => 'Nilai terlalu kecil (minimal :min).',
            '*.max' => 'Nilai terlalu besar (maksimal :max).',
        ]));
        $changes = WeddingSettings::update($values, $request->user());

        $notes = [];
        if (isset($changes['rsvp.max_party_size'])) {
            $over = Rsvp::where('party_size', '>', $changes['rsvp.max_party_size']['to'])->count();
            $over > 0 && $notes[] = "{$over} RSVP lama melebihi batas baru dan tetap tersimpan apa adanya.";
        }
        if (isset($changes['guest.max_profiles'])) {
            $full = BrowserSession::where('profiles_created', '>=', $changes['guest.max_profiles']['to'])->count();
            $full > 0 && $notes[] = "{$full} sesi browser sudah mencapai batas baru; profil yang ada tidak dihapus.";
        }
        if (isset($changes['memories.storage_limit_mb']) && MemoryDirectory::summary()['storageBytes'] > $changes['memories.storage_limit_mb']['to'] * 1024 * 1024) {
            $notes[] = 'Pemakaian storage sudah melebihi batas baru: upload media baru ditolak, kenangan lama tetap tersimpan.';
        }
        $message = $changes === [] ? 'Tidak ada perubahan.' : trim('Pengaturan disimpan. '.implode(' ', $notes));
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }
}
