<?php

namespace Tests\Feature\Content;

use App\Content\ContentSchema;
use App\Models\ContentAsset;
use App\Models\ContentRevision;
use App\Models\ContentSection;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

/** Phase 6.1 media: gallery video (not guest memories), two background tracks, local media-pack import. */
class ContentMediaTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.content.disk'));
        $this->requiresFfmpeg();
    }

    private function upload(string $fixture, string $kind)
    {
        return $this->withHeader('Accept', 'application/json')->post('/admin/content-assets', ['file' => $this->mediaUpload($fixture, 'x.mp4', 'video/mp4'), 'kind' => $kind]);
    }

    /** A media pack folder like the owner's (manifest + files) built from synthetic fixtures. */
    private function pack(array $manifestOverrides = []): string
    {
        $dir = sys_get_temp_dir().'/jb-pack-'.bin2hex(random_bytes(4));
        mkdir("{$dir}/gallery", 0700, true);
        mkdir("{$dir}/music", 0700, true);
        copy($this->mediaFixture('photo.png'), "{$dir}/gallery/a.png");
        copy($this->mediaFixture('photo-big.png'), "{$dir}/gallery/b.png");
        copy($this->mediaFixture('video.mp4'), "{$dir}/gallery/v.mp4");
        copy($this->mediaFixture('audio.ogg'), "{$dir}/music/1.ogg");
        copy($this->mediaFixture('audio.m4a'), "{$dir}/music/2.m4a");
        file_put_contents("{$dir}/manifest.json", json_encode(array_replace([
            'photos' => [['file' => 'gallery/b.png', 'alt' => 'Foto dua', 'order' => 2], ['file' => 'gallery/a.png', 'alt' => 'Foto satu', 'order' => 1]],
            'video' => ['file' => 'gallery/v.mp4', 'poster' => 'gallery/a.png', 'title' => 'Video Prewedding'],
            'music' => [['file' => 'music/1.ogg'], ['file' => 'music/2.m4a']],
        ], $manifestOverrides)));

        return $dir;
    }

    public function test_gallery_video_is_validated_by_content_and_private_until_published(): void
    {
        $this->actingAsAdmin();
        $this->upload('video.webm', 'video')->assertStatus(422)->assertJsonPath('code', 'MEDIA_INVALID');
        $this->upload('photo.png', 'video')->assertStatus(422);
        config(['wedding.content.video.max_bytes' => 1000]);
        $this->upload('video.mp4', 'video')->assertStatus(413);
        config(['wedding.content.video.max_bytes' => 12_000_000]);

        $video = $this->upload('video.mp4', 'video')->assertCreated()->assertJsonPath('data.kind', 'video')->assertJsonPath('data.width', 640)->json('data.id');
        $this->assertSame('video/mp4', ContentAsset::find($video)->mime);

        $this->put('/admin/content/gallery/draft', ['data' => ['items' => [], 'video' => $video, 'videoPoster' => null, 'videoCaption' => 'Prewed'],
            'lockVersion' => ContentSection::find('gallery')->lock_version])->assertSessionHasNoErrors();
        $this->flushHeaders();
        $this->get("/api/v1/content/assets/{$video}")->assertNotFound(); // draft media stays private

        $this->post('/admin/content/gallery/publish', ['lockVersion' => ContentSection::find('gallery')->lock_version])->assertSessionHasNoErrors();
        $this->flushHeaders();
        $range = $this->get("/api/v1/content/assets/{$video}", ['Range' => 'bytes=0-99'])->assertStatus(206);
        $this->assertSame('video/mp4', $range->headers->get('Content-Type'));
        $script = (string) $this->get('/api/v1/content/published.js')->getContent();
        $this->assertStringContainsString('"galleryVideo":{"src":"\/api\/v1\/content\/assets\/'.$video.'","poster":null,"caption":"Prewed"}', $script);
    }

    public function test_import_creates_drafts_once_reuses_assets_and_never_publishes(): void
    {
        $admin = User::factory()->create(['role' => 'developer']);
        $dir = $this->pack();

        $this->artisan('content:import-media', ['dir' => $dir, '--admin' => $admin->email])->assertSuccessful();
        $this->assertSame(['audio' => 2, 'image' => 2, 'video' => 1], ContentAsset::selectRaw('kind, COUNT(*) AS n')->groupBy('kind')->pluck('n', 'kind')->map(fn ($n) => (int) $n)->sortKeys()->all());
        $this->assertSame(5, ContentAsset::count(), 'poster reuses the identical photo');
        $gallery = ContentSection::with('draft')->find('gallery')->draft;
        $this->assertSame(['Foto satu', 'Foto dua'], array_column($gallery->data['items'], 'alt'), 'manifest order');
        $this->assertSame('Video Prewedding', $gallery->data['videoCaption']);
        $audio = ContentSection::with('draft')->find('audio')->draft->data;
        $this->assertNotNull($audio['music']);
        $this->assertNotNull($audio['musicGame']);
        $this->assertNotSame($audio['music'], $audio['musicGame']);
        $this->assertCount(8, $audio['lines'], 'greeting lines kept');
        $this->assertSame(0, ContentRevision::where('state', 'published')->count(), 'import never publishes');

        // Re-running is a no-op: same assets, no new draft versions.
        $this->artisan('content:import-media', ['dir' => $dir, '--admin' => $admin->email])->assertSuccessful()->expectsOutputToContain('0 baru, 6 dipakai ulang');
        $this->assertSame(5, ContentAsset::count());
        $this->assertSame(2, ContentRevision::count());
    }

    public function test_import_refuses_paths_outside_the_pack_and_unknown_admins(): void
    {
        $admin = User::factory()->create();
        $dir = $this->pack(['photos' => [['file' => '../../etc/passwd', 'alt' => 'x', 'order' => 1]]]);
        $this->artisan('content:import-media', ['dir' => $dir, '--admin' => $admin->email])->assertFailed();
        $this->artisan('content:import-media', ['dir' => $this->pack(), '--admin' => 'bukan-admin@example.test'])->assertFailed();
        $this->assertSame(0, ContentAsset::count());
        $this->assertSame(0, ContentRevision::count());
    }

    public function test_two_music_tracks_reach_the_game(): void
    {
        $this->actingAsAdmin();
        $one = $this->upload('audio.ogg', 'audio')->assertCreated()->json('data.id');
        $two = $this->upload('audio.m4a', 'audio')->assertCreated()->json('data.id');
        $form = array_replace(ContentSchema::toForm('audio', ContentSchema::defaults('audio')), ['music' => $one, 'musicGame' => $two]);
        $this->put('/admin/content/audio/draft', ['data' => [...$form, 'musicVolume' => 150], 'lockVersion' => ContentSection::find('audio')->lock_version])
            ->assertInvalid('musicVolume'); // never amplified (no clipping)
        $this->put('/admin/content/audio/draft', ['data' => [...$form, 'musicVolume' => 42], 'lockVersion' => ContentSection::find('audio')->lock_version])->assertSessionHasNoErrors();
        $this->post('/admin/content/audio/publish', ['lockVersion' => ContentSection::find('audio')->lock_version])->assertSessionHasNoErrors();
        $this->flushHeaders();
        $this->assertStringContainsString('"music":{"src":"\/api\/v1\/content\/assets\/'.$one.'","gameSrc":"\/api\/v1\/content\/assets\/'.$two.'","volume":0.42,"gameVolume":1', (string) $this->get('/api/v1/content/published.js')->getContent());
    }
}
