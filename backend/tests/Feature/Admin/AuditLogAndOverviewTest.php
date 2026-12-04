<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuditLogAndOverviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_audit_log_filters_by_text_action_actor_admin_and_date(): void
    {
        $admin = $this->actingAsAdmin();
        $other = User::factory()->withTwoFactor()->create(['name' => 'Nadzhifah']);
        Audit::record('admin.settings_updated', $admin);
        Audit::record('admin.export', $other, null, ['type' => 'guests']);
        Audit::record('system.database_backup');
        AuditLog::query()->where('action', 'system.database_backup')->toBase()->update(['created_at' => '2026-11-20 10:00:00']);

        $total = fn (string $query) => $this->get('/admin/audit-log?'.$query)->viewData('page')['props']['logs']['total'];

        $this->assertSame(1, $total('action=admin.settings'));
        $this->assertSame(2, $total('actor_type=admin'));
        $this->assertSame(1, $total('admin_id='.$other->id));
        $this->assertSame(1, $total('q=backup'));
        $this->assertSame(1, $total('from=2026-11-20&to=2026-11-20'));
        $this->get('/admin/audit-log?actor_type=root')->assertSessionHasErrors('actor_type');
        $this->get('/admin/audit-log?admin_id=99999')->assertSessionHasErrors('admin_id');
        $this->get('/admin/audit-log')->assertInertia(fn ($page) => $page->where('logs.data.0.adminName', null)->has('logs.data.0.metadata'));
    }

    public function test_audit_log_has_no_edit_or_delete_endpoints(): void
    {
        $this->actingAsAdmin();
        $log = Audit::record('test.event');

        $this->put("/admin/audit-log/{$log->id}")->assertStatus(404);
        $this->delete("/admin/audit-log/{$log->id}")->assertStatus(404);
        $this->delete('/admin/audit-log')->assertStatus(405);
        $this->assertSame(1, AuditLog::count() - AuditLog::where('action', '!=', 'test.event')->count());
    }

    public function test_audit_export_contains_redacted_metadata_and_is_itself_audited(): void
    {
        $this->actingAsAdmin();
        Audit::record('test.event', null, null, ['password' => 'rahasia', 'email' => 'a@example.test']);

        $csv = $this->get('/admin/exports/audit-log?action=test.')->streamedContent();

        $this->assertStringContainsString('[REDACTED]', $csv);
        $this->assertStringNotContainsString('rahasia', $csv);
        $this->assertSame(1, AuditLog::where('action', 'admin.export')->count());
    }

    public function test_overview_metrics_match_the_database(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('A', 'attending', 3);
        $this->seedGuest('B', 'attending', 2, ['blocked_at' => now()]);
        $this->seedGuest('C', 'not_attending');
        $this->seedGuest('D', 'undecided', 4, [], ['blocked_at' => now()]);
        $this->seedGuest('E', null, 1, [], ['is_demo' => true]);

        $this->get('/admin')->assertInertia(fn ($page) => $page->component('dashboard')
            ->where('metrics.profiles.total', 5)
            ->where('metrics.profiles.active', 3)
            ->where('metrics.profiles.blocked', 2)
            ->where('metrics.profiles.demo', 1)
            ->where('metrics.profiles.sessions', 5)
            ->where('metrics.rsvp.responses', 4)
            ->where('metrics.rsvp.attending', 2)
            ->where('metrics.rsvp.notAttending', 1)
            ->where('metrics.rsvp.undecided', 1)
            ->where('metrics.rsvp.expectedPeople', 5)
            ->where('metrics.rsvp.undecidedPeople', 4)
            ->where('metrics.expectedGuests', 2000)
            ->where('metrics.period', '30d')
            ->has('metrics.trend', 30));
    }

    public function test_trend_buckets_use_jakarta_days_and_period_filter(): void
    {
        // Move the clock first: the admin session lifetime check would otherwise log us out.
        $this->travelTo(now()->setTimezone('Asia/Jakarta')->setTime(12, 0)->utc());
        $this->actingAsAdmin();
        $today = now('Asia/Jakarta')->format('Y-m-d');
        // 17:30 UTC yesterday is 00:30 WIB today.
        $this->seedGuest('Dini Hari', null, 1, ['created_at' => now('Asia/Jakarta')->startOfDay()->addMinutes(30)->utc()]);

        $this->get('/admin?period=7d')->assertInertia(fn ($page) => $page->has('metrics.trend', 7)
            ->where('metrics.trend.6.date', $today)->where('metrics.trend.6.profiles', 1));
        $this->get('/admin?period=1y')->assertSessionHasErrors('period');
    }

    public function test_empty_database_renders_zeroes_not_errors(): void
    {
        $this->actingAsAdmin();

        $this->get('/admin')->assertOk()->assertInertia(fn ($page) => $page->where('metrics.profiles.total', 0)->where('metrics.rsvp.expectedPeople', 0)->where('metrics.recentGuestActivity', []));
        $this->get('/admin/guests')->assertOk()->assertInertia(fn ($page) => $page->where('guests.total', 0));
        $this->get('/admin/rsvps')->assertOk();
        $this->get('/admin/reports')->assertOk();
        $this->get('/admin/wedding-settings')->assertOk();
    }
}
