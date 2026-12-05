<?php

namespace Tests\Feature\Admin;

use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\Rsvp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DemoDataAndScaleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // demo-data writes synthetic media files: keep them off the real private disk.
        Storage::fake(config('wedding.memories.disk'));
    }

    public function test_demo_data_is_marked_and_clearing_never_touches_real_guests(): void
    {
        $real = $this->seedGuest('Tamu Nyata', 'attending', 2);

        $this->assertSame(0, Artisan::call('wedding:demo-data', ['--profiles' => 120]));
        $this->assertSame(121, GuestProfile::count());
        $this->assertSame(BrowserSession::count() - 1, BrowserSession::where('is_demo', true)->count());

        $this->assertNotSame([], Storage::disk(config('wedding.memories.disk'))->allFiles('media'), 'synthetic media created');
        $this->assertSame(0, Artisan::call('wedding:demo-data', ['--clear' => true]));
        $this->assertSame([], Storage::disk(config('wedding.memories.disk'))->allFiles('media'), 'demo media files removed too');
        $this->assertSame([$real->id], GuestProfile::pluck('id')->all());
        $this->assertSame(1, Rsvp::count());
        $this->assertSame(0, BrowserSession::where('is_demo', true)->count());
    }

    public function test_demo_data_refuses_to_run_in_production(): void
    {
        $this->app['env'] = 'production';

        $this->assertSame(1, Artisan::call('wedding:demo-data', ['--profiles' => 10]));
        $this->assertSame(0, GuestProfile::count());
    }

    public function test_dashboard_with_two_thousand_profiles_stays_bounded(): void
    {
        Artisan::call('wedding:demo-data', ['--profiles' => 2000]);
        $this->actingAsAdmin();
        $this->assertSame(2000, GuestProfile::count());

        $timings = [];
        foreach (['/admin', '/admin/guests?per_page=100', '/admin/guests?duplicates=1&sort=name', '/admin/rsvps?per_page=100', '/admin/audit-log',
            '/admin/memories/text?per_page=100', '/admin/memories/audio?per_page=100&read=unread', '/admin/memories/video?per_page=100&sort=name'] as $uri) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $start = hrtime(true);
            $this->get($uri)->assertOk();
            $timings[$uri] = [round((hrtime(true) - $start) / 1e6), count(DB::getQueryLog())];
            $this->assertLessThanOrEqual(20, $timings[$uri][1], "{$uri} query count");
            $this->assertLessThan(3000, $timings[$uri][0], "{$uri} took {$timings[$uri][0]} ms");
        }

        $start = hrtime(true);
        $csv = $this->get('/admin/exports/guests')->streamedContent();
        $exportMs = round((hrtime(true) - $start) / 1e6);
        $this->assertSame(2001, substr_count($csv, "\n"));
        $this->assertLessThan(10000, $exportMs);

        fwrite(STDERR, PHP_EOL.'[2000 profil] '.json_encode([...$timings, 'export guests (ms)' => $exportMs]).PHP_EOL);
    }
}
