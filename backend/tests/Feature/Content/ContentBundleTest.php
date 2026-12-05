<?php

namespace Tests\Feature\Content;

use App\Models\ContentAsset;
use App\Models\ContentRevision;
use App\Models\ContentSection;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

/** Phase 7: published CMS content moves between environments as drafts; files are verified and re-validated. */
class ContentBundleTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.content.disk'));
        $this->requiresFfmpeg();
    }

    private function publishGallery(): string
    {
        $this->actingAsAdmin();
        $image = $this->withHeader('Accept', 'application/json')->post('/admin/content-assets', ['file' => $this->mediaUpload('photo.png', 'a.png', 'image/png'), 'kind' => 'image'])->assertCreated()->json('data.id');
        $this->put('/admin/content/gallery/draft', ['data' => ['items' => [['image' => $image, 'alt' => 'Foto uji', 'caption' => null]], 'video' => null, 'videoPoster' => null, 'videoCaption' => null],
            'lockVersion' => ContentSection::find('gallery')->lock_version])->assertSessionHasNoErrors();
        $this->post('/admin/content/gallery/publish', ['lockVersion' => ContentSection::find('gallery')->lock_version])->assertSessionHasNoErrors();

        return $image;
    }

    /** Simulates an empty target environment (fresh content tables and storage). */
    private function emptyTarget(): void
    {
        DB::table('content_sections')->update(['draft_revision_id' => null, 'published_revision_id' => null]);
        ContentRevision::query()->delete();
        ContentAsset::query()->delete();
        Storage::fake(config('wedding.content.disk'));
    }

    public function test_export_then_import_on_an_empty_target_creates_drafts_with_new_assets(): void
    {
        $old = $this->publishGallery();
        $sha = ContentAsset::find($old)->sha256;
        $dir = sys_get_temp_dir().'/jb-bundle-'.bin2hex(random_bytes(4));
        $this->artisan('content:bundle', ['action' => 'export', 'dir' => $dir])->assertSuccessful();
        $this->assertFileExists("{$dir}/manifest.json");

        $this->emptyTarget();
        $admin = User::factory()->create(['role' => 'developer']);
        $this->artisan('content:bundle', ['action' => 'import', 'dir' => $dir, '--admin' => $admin->email])->assertSuccessful();

        $draft = ContentSection::with('draft')->find('gallery')->draft;
        $new = $draft->data['items'][0]['image'];
        $this->assertSame('Foto uji', $draft->data['items'][0]['alt']);
        $this->assertSame($sha, ContentAsset::find($new)->sha256);
        Storage::disk(config('wedding.content.disk'))->assertExists(ContentAsset::find($new)->storage_key);
        $this->assertNull(ContentSection::find('gallery')->published_revision_id, 'import never publishes');

        // Idempotent: a second import reuses the asset and keeps the same draft.
        $this->artisan('content:bundle', ['action' => 'import', 'dir' => $dir, '--admin' => $admin->email])->assertSuccessful()->expectsOutputToContain('gallery: draf sudah sama');
        $this->assertSame(1, ContentAsset::count());
    }

    public function test_import_refuses_a_tampered_file_and_unknown_sections_without_changes(): void
    {
        $this->publishGallery();
        $dir = sys_get_temp_dir().'/jb-bundle-'.bin2hex(random_bytes(4));
        $this->artisan('content:bundle', ['action' => 'export', 'dir' => $dir])->assertSuccessful();
        $this->emptyTarget();
        $admin = User::factory()->create(['role' => 'developer']);

        $file = glob("{$dir}/assets/*")[0];
        file_put_contents($file, 'x', FILE_APPEND);
        $this->artisan('content:bundle', ['action' => 'import', 'dir' => $dir, '--admin' => $admin->email])->assertFailed();

        $manifest = json_decode((string) file_get_contents("{$dir}/manifest.json"), true);
        $manifest['sections']['payout'] = [];
        file_put_contents("{$dir}/manifest.json", json_encode($manifest));
        $this->artisan('content:bundle', ['action' => 'import', 'dir' => $dir, '--admin' => $admin->email])->assertFailed();
        $this->artisan('content:bundle', ['action' => 'import', 'dir' => $dir, '--admin' => 'bukan@example.test'])->assertFailed();

        $this->assertSame(0, ContentAsset::count());
        $this->assertSame(0, ContentRevision::count());
    }
}
