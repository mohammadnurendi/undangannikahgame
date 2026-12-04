<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\Rsvp;
use App\Models\RsvpHistory;
use App\Models\WeddingSetting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminRsvpAndExportTest extends TestCase
{
    use RefreshDatabase;

    public function test_rsvp_list_filters_sorts_and_summarises_headcount(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('Hadir Tiga', 'attending', 3);
        $this->seedGuest('Hadir Satu', 'attending', 1);
        $this->seedGuest('Tidak', 'not_attending');
        $this->seedGuest('Ragu', 'undecided', 2);
        $this->seedGuest('Tanpa RSVP');

        $this->get('/admin/rsvps')->assertInertia(fn ($page) => $page->component('rsvps/index')
            ->where('rsvps.total', 4)
            ->where('summary.attending', 2)->where('summary.notAttending', 1)->where('summary.undecided', 1)
            ->where('summary.expectedPeople', 4)->where('summary.undecidedPeople', 2));
        $this->get('/admin/rsvps?status=attending&sort=party_desc')->assertInertia(fn ($page) => $page
            ->where('rsvps.total', 2)->where('rsvps.data.0.displayName', 'Hadir Tiga'));
        $this->get('/admin/rsvps?q=ragu')->assertInertia(fn ($page) => $page->where('rsvps.total', 1));
        $this->get('/admin/rsvps?sort=random')->assertSessionHasErrors('sort');
    }

    public function test_admin_can_create_and_edit_an_rsvp_within_the_limit_with_audit_and_history(): void
    {
        $admin = $this->actingAsAdmin();
        $guest = $this->seedGuest('Belum Jawab');

        $this->put("/admin/guests/{$guest->id}/rsvp", ['name' => 'Belum Jawab', 'status' => 'attending', 'partySize' => 4])->assertSessionHasNoErrors();
        $this->put("/admin/guests/{$guest->id}/rsvp", ['name' => 'Belum Jawab', 'status' => 'attending', 'partySize' => 6])->assertSessionHasErrors('partySize');

        $rsvp = Rsvp::sole();
        $this->assertSame(4, $rsvp->party_size);
        $this->assertSame('admin', $rsvp->last_updated_by);
        $this->assertSame($admin->id, $rsvp->updated_by_admin_id);
        $this->assertSame('admin', RsvpHistory::sole()->actor_type);
        $log = AuditLog::where('action', 'admin.rsvp_updated')->sole();
        $this->assertSame($guest->id, $log->target_id);
        $this->assertSame(['status' => 'attending', 'party_size' => 4], $log->metadata['to']);
    }

    public function test_admin_can_still_record_rsvps_while_guest_rsvp_is_closed(): void
    {
        $this->actingAsAdmin();
        WeddingSetting::where('key', 'rsvp.enabled')->update(['value' => json_encode(false)]);
        $guest = $this->seedGuest('Lewat Telepon');

        $this->put("/admin/guests/{$guest->id}/rsvp", ['name' => 'Lewat Telepon', 'status' => 'not_attending'])->assertSessionHasNoErrors();
        $this->assertSame(0, Rsvp::sole()->party_size);
    }

    public function test_exports_need_recent_password_confirmation(): void
    {
        $user = $this->actingAsAdmin();
        $now = now()->getTimestamp();
        $this->actingAs($user)->withSession(['admin.auth_started_at' => $now, 'admin.last_seen_at' => $now, 'auth.password_confirmed_at' => $now - 3600]);

        $this->get('/admin/exports/guests')->assertRedirect('/admin/user/confirm-password');
        $this->assertSame(0, AuditLog::where('action', 'admin.export')->count());
    }

    public function test_guest_export_is_excel_friendly_filtered_audited_and_formula_safe(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('=HYPERLINK("http://jahat.example","klik")', 'attending', 2);
        $this->seedGuest('@SUM(A1:A9)');
        $this->seedGuest('+62 Tamu');
        $this->seedGuest('-Minus', null, 1, ['blocked_at' => now()]);
        $this->seedGuest('Biasa Saja');

        $response = $this->get('/admin/exports/guests')->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')->assertHeader('Cache-Control', 'no-store, private');
        $csv = $response->streamedContent();

        $this->assertStringStartsWith("\u{FEFF}\"Guest ID\",", $csv);
        $this->assertMatchesRegularExpression('/attachment; filename=jalan-berdua_tamu_\d{4}-\d{2}-\d{2}_\d{4}\.csv/', $response->headers->get('Content-Disposition'));
        foreach (["'=HYPERLINK", "'@SUM", "'+62 Tamu", "'-Minus"] as $neutralised) {
            $this->assertStringContainsString($neutralised, $csv);
        }
        $this->assertDoesNotMatchRegularExpression('/(^|,|")=HYPERLINK/m', $csv);
        $this->assertSame(6, substr_count($csv, "\n"), 'header + 5 rows');

        $blocked = $this->get('/admin/exports/guests?status=blocked&delimiter=semicolon')->streamedContent();
        $this->assertSame(2, substr_count($blocked, "\n"), 'export honours the active filters');
        $this->assertStringContainsString('"Guest ID";"Nama (diisi tamu)";', $blocked);

        $exports = AuditLog::where('action', 'admin.export')->orderBy('id')->get();
        $this->assertCount(2, $exports);
        $this->assertSame(['type' => 'guests', 'filters' => ['status' => 'blocked']], $exports[1]->metadata);
    }

    public function test_rsvp_and_attendance_summary_exports(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('Hadir', 'attending', 3);
        $this->seedGuest('Demo Hadir', 'attending', 2, [], ['is_demo' => true]);
        $this->seedGuest('Ragu', 'undecided', 4);

        $rsvps = $this->get('/admin/exports/rsvps?status=attending')->assertOk()->streamedContent();
        $this->assertSame(3, substr_count($rsvps, "\n"));
        $this->assertStringContainsString('Hadir,3,', $rsvps);

        $summary = $this->get('/admin/exports/attendance-summary')->assertOk()->streamedContent();
        $this->assertStringContainsString('"Perkiraan orang hadir (hanya status hadir)",5,3', $summary);
        $this->assertStringContainsString('"Orang dari jawaban belum memastikan (tidak dijumlahkan)",4,4', $summary);
        $this->assertStringContainsString('"Kehadiran aktual (check-in)","belum tersedia"', $summary);
    }

    public function test_exports_require_authentication(): void
    {
        foreach (['guests', 'rsvps', 'attendance-summary', 'audit-log'] as $type) {
            $this->get("/admin/exports/{$type}")->assertRedirect('/admin/login');
        }
    }
}
