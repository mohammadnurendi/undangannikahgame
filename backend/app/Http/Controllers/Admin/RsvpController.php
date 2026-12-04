<?php

namespace App\Http\Controllers\Admin;

use App\Actions\Rsvp\SaveRsvp;
use App\Admin\RsvpDirectory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\RsvpFilters;
use App\Http\Requests\RsvpRequest;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use App\Support\Audit;
use App\Support\Csv;
use App\Support\WeddingSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RsvpController extends Controller
{
    public const LABELS = ['attending' => 'Hadir', 'not_attending' => 'Tidak hadir', 'undecided' => 'Belum memastikan'];

    public function index(RsvpFilters $request): Response
    {
        $page = RsvpDirectory::query($request)->paginate($request->perPage())->withQueryString();

        return Inertia::render('rsvps/index', [
            'rsvps' => $page->through(fn (Rsvp $r) => RsvpDirectory::row($r)),
            'filters' => $request->filters(),
            'summary' => RsvpDirectory::summary(),
            'maxPartySize' => WeddingSettings::int('rsvp.max_party_size'),
            'rsvpEnabled' => (bool) WeddingSettings::get('rsvp.enabled'),
        ]);
    }

    /** Admin create/edit of a profile's RSVP: same validation and limit as guests, audited. */
    public function update(RsvpRequest $request, GuestProfile $profile, SaveRsvp $save): RedirectResponse
    {
        $result = $save->handle($profile, $request->rsvpData(), $request->user());
        Inertia::flash('toast', ['type' => 'success', 'message' => $result['changed'] ? 'RSVP disimpan.' : 'Tidak ada perubahan.']);

        return back();
    }

    public function export(RsvpFilters $request): StreamedResponse
    {
        Audit::record('admin.export', $request->user(), null, ['type' => 'rsvps', 'filters' => $request->filters()]);
        $rows = RsvpDirectory::query($request)->lazy(500)->map(function (Rsvp $r) {
            $row = RsvpDirectory::row($r);

            return [$row['profileId'], $row['displayName'], $row['respondentName'], self::LABELS[$row['status']], $row['partySize'],
                $row['lastUpdatedBy'] === 'admin' ? 'admin' : 'tamu', GuestController::wib($row['createdAt']), GuestController::wib($row['updatedAt']),
                $row['blocked'] ? 'diblokir' : 'aktif', $row['isDemo'] ? 'demo' : 'nyata'];
        });

        return Csv::download(Csv::filename('rsvp'), ['Guest ID', 'Nama profil', 'Nama di RSVP', 'Status', 'Jumlah orang', 'Terakhir diubah oleh', 'Dibuat (WIB)', 'Diperbarui (WIB)', 'Status profil', 'Sumber data'], $rows, $request->delimiter());
    }

    /** Attendance summary (no personal data): counts per status, expected people, target. */
    public function summaryExport(Request $request): StreamedResponse
    {
        $delimiter = $request->validate(['delimiter' => ['nullable', 'in:comma,semicolon']])['delimiter'] ?? 'comma';
        Audit::record('admin.export', $request->user(), null, ['type' => 'attendance_summary']);
        $all = RsvpDirectory::summary();
        $real = RsvpDirectory::summary(false);
        $rows = [
            ['Jawaban RSVP', $all['responses'], $real['responses']],
            ['Hadir (jawaban)', $all['attending'], $real['attending']],
            ['Tidak hadir (jawaban)', $all['notAttending'], $real['notAttending']],
            ['Belum memastikan (jawaban)', $all['undecided'], $real['undecided']],
            ['Perkiraan orang hadir (hanya status hadir)', $all['expectedPeople'], $real['expectedPeople']],
            ['Orang dari jawaban belum memastikan (tidak dijumlahkan)', $all['undecidedPeople'], $real['undecidedPeople']],
            ['Target estimasi tamu (pengaturan)', WeddingSettings::int('event.expected_guests'), WeddingSettings::int('event.expected_guests')],
            ['Kehadiran aktual (check-in)', 'belum tersedia', 'belum tersedia'],
        ];

        return Csv::download(Csv::filename('ringkasan-kehadiran'), ['Ukuran', 'Semua data', 'Tanpa data demo'], $rows, $delimiter === 'semicolon' ? ';' : ',');
    }
}
