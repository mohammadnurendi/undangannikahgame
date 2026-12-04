<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminGuestsTest extends TestCase
{
    use RefreshDatabase;

    private function list(string $query = '')
    {
        return $this->get('/admin/guests'.($query ? '?'.$query : ''));
    }

    private function ids($response): array
    {
        return collect($response->viewData('page')['props']['guests']['data'])->pluck('displayName')->sort()->values()->all();
    }

    public function test_search_by_name_and_guest_id_prefix(): void
    {
        $this->actingAsAdmin();
        $budi = $this->seedGuest('Budi Santoso');
        $this->seedGuest('Siti Aminah');

        $this->assertSame(['Budi Santoso'], $this->ids($this->list('q=budi')));
        $this->assertSame(['Budi Santoso'], $this->ids($this->list('q='.substr($budi->id, 0, 10))));
        $this->assertSame([], $this->ids($this->list('q=%25')), 'LIKE wildcards are escaped');
        $this->list('q=budi')->assertInertia(fn ($page) => $page->where('guests.total', 1)->where('filters.q', 'budi'));
    }

    public function test_status_rsvp_duplicate_source_and_date_filters(): void
    {
        $this->actingAsAdmin();
        $this->seedGuest('Aktif Hadir', 'attending', 2);
        $this->seedGuest('Diblokir', null, 1, ['blocked_at' => now()]);
        $this->seedGuest('Sesi Diblokir', 'undecided', 1, [], ['blocked_at' => now()]);
        $this->seedGuest('Demo Tamu', 'not_attending', 0, [], ['is_demo' => true]);
        $this->seedGuest('Kembar');
        $this->seedGuest('KEMBAR');
        // Same name inside ONE session is not a cross-session duplicate.
        $shared = $this->seedGuest('Sendiri');
        $this->seedGuest('Sendiri', null, 1, [], [], BrowserSession::find($shared->browser_session_id));
        $this->seedGuest('Lama', null, 1, ['created_at' => '2026-11-01 03:00:00']);

        $this->assertSame(['Diblokir', 'Sesi Diblokir'], $this->ids($this->list('status=blocked')));
        $this->assertSame(['Aktif Hadir'], $this->ids($this->list('rsvp=attending')));
        $this->assertCount(6, $this->ids($this->list('rsvp=none')));
        $this->assertSame(['KEMBAR', 'Kembar'], $this->ids($this->list('duplicates=1')));
        $this->assertSame(['Demo Tamu'], $this->ids($this->list('source=demo')));
        $this->assertSame(['Lama'], $this->ids($this->list('from=2026-11-01&to=2026-11-01')));
    }

    public function test_jakarta_calendar_day_bounds_are_used_for_date_filters(): void
    {
        $this->actingAsAdmin();
        // 18:30 UTC on 1 Dec is 01:30 WIB on 2 Dec.
        $this->seedGuest('Lewat Tengah Malam', null, 1, ['created_at' => '2026-12-01 18:30:00']);

        $this->assertSame([], $this->ids($this->list('from=2026-12-01&to=2026-12-01')));
        $this->assertSame(['Lewat Tengah Malam'], $this->ids($this->list('from=2026-12-02&to=2026-12-02')));
    }

    public function test_sorting_and_server_side_pagination(): void
    {
        $this->actingAsAdmin();
        foreach (['Cici', 'Ani', 'Budi'] as $i => $name) {
            $this->seedGuest($name, null, 1, ['created_at' => now()->subDays(3 - $i)]);
        }

        $this->list('sort=name')->assertInertia(fn ($page) => $page->where('guests.data.0.displayName', 'Ani')->where('guests.data.2.displayName', 'Cici'));
        $this->list('sort=oldest')->assertInertia(fn ($page) => $page->where('guests.data.0.displayName', 'Cici'));
        $this->list('per_page=10&page=1')->assertInertia(fn ($page) => $page->where('guests.per_page', 10)->where('guests.total', 3));
    }

    public function test_unknown_filters_sorts_and_oversized_pages_are_rejected(): void
    {
        $this->actingAsAdmin();

        $this->list('per_page=500')->assertSessionHasErrors('per_page');
        $this->list('sort=created_at;drop table users')->assertSessionHasErrors('sort');
        $this->list('status=deleted')->assertSessionHasErrors('status');
        $this->list('from=kemarin')->assertSessionHasErrors('from');
        $this->list('from=2026-12-05&to=2026-12-01')->assertSessionHasErrors('to');
    }

    public function test_list_uses_a_constant_number_of_queries(): void
    {
        $this->actingAsAdmin();
        $count = function () {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->list('per_page=100')->assertOk();

            return count(DB::getQueryLog());
        };

        foreach (range(1, 5) as $i) {
            $this->seedGuest("Tamu {$i}", 'attending', 2);
        }
        $few = $count();
        foreach (range(6, 60) as $i) {
            $this->seedGuest("Tamu {$i}", $i % 2 ? 'attending' : null, 2);
        }
        $many = $count();

        $this->assertSame($few, $many, 'no N+1: query count must not grow with rows');
        $this->assertLessThanOrEqual(12, $many);
    }

    public function test_detail_shows_profile_session_and_rsvp_without_secrets(): void
    {
        $this->actingAsAdmin();
        $guest = $this->seedGuest('Detail Tamu', 'attending', 3);
        $sibling = $this->seedGuest('Saudara', null, 1, [], [], BrowserSession::find($guest->browser_session_id));
        $hash = BrowserSession::find($guest->browser_session_id)->token_hash;

        $response = $this->get("/admin/guests/{$guest->id}")->assertOk()->assertInertia(fn ($page) => $page->component('guests/show')
            ->where('profile.displayName', 'Detail Tamu')
            ->where('rsvp.partySize', 3)
            ->where('session.profiles.1.id', $sibling->id)
            ->where('maxPartySize', 5));

        $this->assertStringNotContainsString($hash, $response->getContent());
        $this->assertStringNotContainsString('token_hash', $response->getContent());
        $this->get('/admin/guests/01aaaaaaaaaaaaaaaaaaaaaaaa')->assertNotFound();
    }

    public function test_profile_block_is_enforced_by_the_guest_api_and_audited(): void
    {
        $guest = $this->startGuestSession();
        $profileId = $this->createProfile($guest, 'Akan Diblokir')->json('data.id');
        $this->flushHeaders();
        $admin = $this->actingAsAdmin();

        $this->post("/admin/guests/{$profileId}/block", ['reason' => 'Nama tidak pantas'])->assertRedirect();
        $this->asGuest($guest)->getJson('/api/v1/me')->assertForbidden()->assertJsonPath('code', 'PROFILE_BLOCKED');

        $this->flushHeaders();
        $this->actingAs($admin);
        $this->delete("/admin/guests/{$profileId}/block")->assertRedirect();
        $this->asGuest($guest)->getJson('/api/v1/me')->assertOk();

        $this->assertSame(['admin.profile_blocked', 'admin.profile_unblocked'], AuditLog::where('target_id', $profileId)->where('actor_type', 'admin')->orderBy('id')->pluck('action')->all());
        $this->assertSame('Nama tidak pantas', AuditLog::where('action', 'admin.profile_blocked')->sole()->metadata['reason']);
    }

    public function test_session_block_reports_its_impact_and_stops_every_profile(): void
    {
        $guest = $this->startGuestSession();
        $this->createProfile($guest, 'Ayah');
        $this->createProfile($guest, 'Ibu');
        $sessionId = BrowserSession::sole()->id;
        $this->flushHeaders();
        $admin = $this->actingAsAdmin();

        $this->post("/admin/sessions/{$sessionId}/block")->assertRedirect();

        $this->assertSame(2, AuditLog::where('action', 'admin.session_blocked')->sole()->metadata['profiles_affected']);
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertForbidden()->assertJsonPath('code', 'SESSION_BLOCKED');
        $this->asGuest($guest)->postJson('/api/v1/session')->assertForbidden();
        $this->assertSame(2, GuestProfile::count(), 'blocking never deletes data');

        $this->flushHeaders();
        $this->actingAs($admin);
        $this->delete("/admin/sessions/{$sessionId}/block");
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertOk();
    }

    public function test_block_reason_is_validated(): void
    {
        $this->actingAsAdmin();
        $guest = $this->seedGuest('X');

        $this->post("/admin/guests/{$guest->id}/block", ['reason' => str_repeat('a', 201)])->assertSessionHasErrors('reason');
        $this->assertNull($guest->refresh()->blocked_at);
    }

    public function test_guest_pages_require_an_admin(): void
    {
        $guest = $this->seedGuest('Rahasia');

        $this->get('/admin/guests')->assertRedirect('/admin/login');
        $this->post("/admin/guests/{$guest->id}/block")->assertRedirect('/admin/login');

        // An authenticated user without an admin role is refused by the policies.
        $user = User::factory()->withTwoFactor()->create();
        $user->setAttribute('role', 'viewer');
        $this->actingAsAdmin($user);
        $this->get('/admin/guests')->assertForbidden();
        $this->get("/admin/guests/{$guest->id}")->assertForbidden();
        $this->post("/admin/guests/{$guest->id}/block")->assertForbidden();
        $this->get('/admin/exports/guests')->assertForbidden();
        $this->assertNull($guest->refresh()->blocked_at);
    }
}
