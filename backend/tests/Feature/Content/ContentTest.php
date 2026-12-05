<?php

namespace Tests\Feature\Content;

use App\Content\ContentSchema;
use App\Models\AuditLog;
use App\Models\ContentAsset;
use App\Models\ContentRevision;
use App\Models\ContentSection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

class ContentTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.content.disk'));
    }

    private function form(string $section, array $changes = []): array
    {
        $data = ContentSchema::toForm($section, ContentSchema::defaults($section));
        foreach ($changes as $path => $value) {
            Arr::set($data, $path, $value);
        }

        return $data;
    }

    private function lock(string $section): int
    {
        return ContentSection::findOrFail($section)->lock_version;
    }

    private function saveDraft(string $section, array $changes = [], ?int $lock = null): TestResponse
    {
        return $this->put("/admin/content/{$section}/draft", ['data' => $this->form($section, $changes), 'lockVersion' => $lock ?? $this->lock($section)]);
    }

    private function publish(string $section, ?int $lock = null): TestResponse
    {
        return $this->post("/admin/content/{$section}/publish", ['lockVersion' => $lock ?? $this->lock($section)]);
    }

    /** The game's script, decoded. */
    private function script(?string $previewToken = null): array
    {
        $this->flushHeaders();
        $this->unencryptedCookies = [];
        $request = $previewToken ? $this->withUnencryptedCookie('jb_preview', $previewToken) : $this;
        $body = $request->get('/api/v1/content/published.js')->assertOk()->getContent();
        $this->assertStringStartsWith('window.WEDDING_CONTENT=', (string) $body);

        return json_decode(substr((string) $body, strlen('window.WEDDING_CONTENT='), -1), true, flags: JSON_THROW_ON_ERROR);
    }

    private function previewToken(): string
    {
        $response = $this->get('/admin/content/preview')->assertRedirect('/?pratinjau=1');
        $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'jb_preview');
        $this->assertSame('/api/v1/content', $cookie->getPath());
        $this->assertTrue($cookie->isHttpOnly());

        return (string) $cookie->getValue();
    }

    private function upload(string $fixture, string $kind): TestResponse
    {
        return $this->withHeader('Accept', 'application/json')->post('/admin/content-assets', ['file' => $this->mediaUpload($fixture, '../x.php', 'text/html'), 'kind' => $kind]);
    }

    public function test_nothing_published_means_the_game_keeps_its_built_in_content_and_responses_are_cacheable(): void
    {
        $this->assertSame(['preview' => false], $this->script());
        $response = $this->get('/api/v1/content/published.js');
        $response->assertHeader('Content-Type', 'text/javascript; charset=utf-8')->assertHeader('Cache-Control', 'no-cache, private');
        $this->get('/api/v1/content/published.js', ['If-None-Match' => $response->headers->get('ETag')])->assertStatus(304);
    }

    public function test_draft_is_invisible_to_guests_until_published_and_publishing_invalidates_the_cache(): void
    {
        $admin = $this->actingAsAdmin();
        $before = $this->get('/api/v1/content/published.js')->headers->get('ETag');

        $this->saveDraft('story', ['chapters.sd.title' => 'Sejak Sekolah Dasar'])->assertSessionHasNoErrors();
        $this->assertSame(['preview' => false], $this->script(), 'a draft never reaches guests');
        $this->assertSame($before, $this->get('/api/v1/content/published.js')->headers->get('ETag'));

        $token = $this->previewToken();
        $preview = $this->script($token);
        $this->assertTrue($preview['preview']);
        $this->assertSame('Sejak Sekolah Dasar', $preview['story']['chapters'][0]['title']);
        $this->unencryptedCookies = [];
        $this->get('/api/v1/content/published.js')->assertHeader('Cache-Control', 'no-cache, private');
        $this->withUnencryptedCookie('jb_preview', $token)->get('/api/v1/content/published.js')->assertHeader('Cache-Control', 'no-store, private');
        $this->assertSame(['preview' => false], $this->script(str_repeat('x', 48)), 'unknown token = published only');

        $this->publish('story')->assertSessionHasNoErrors();
        $published = $this->script();
        $this->assertSame('Sejak Sekolah Dasar', $published['story']['chapters'][0]['title']);
        $this->assertSame(['sd', 'lulus', 'pondok', 'sahabat', 'rasa', 'taaruf', 'bersama', 'nikah'], array_column($published['story']['chapters'], 'id'));
        $this->assertNotSame($before, $this->get('/api/v1/content/published.js')->headers->get('ETag'));
        $this->assertArrayNotHasKey('couple', $published, 'unpublished sections stay built-in');

        $this->assertSame(['published'], ContentRevision::pluck('state')->all());
        $this->assertNull(ContentSection::find('story')->draft_revision_id);
        $this->assertSame(1, AuditLog::where('action', 'admin.content_published')->where('actor_id', (string) $admin->id)->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.content_previewed')->count());
    }

    public function test_invalid_values_are_refused_and_nothing_is_saved(): void
    {
        $this->actingAsAdmin();
        $this->saveDraft('story', ['costumes.rifqi-sd.baju' => 'red', 'chapters.sd.seconds' => 99, 'chapters.sd.text' => str_repeat('a', 221), 'intro.title' => ''])
            ->assertSessionHasErrors(['costumes.rifqi-sd.baju', 'chapters.sd.seconds', 'chapters.sd.text', 'intro.title']);
        $this->saveDraft('event', ['venue.mapsUrl' => 'https://evil.example/maps', 'akad.startsAt' => '2027-01-10T10:00', 'akad.endsAt' => '2027-01-10T09:00'])
            ->assertSessionHasErrors(['venue.mapsUrl', 'akad.endsAt']);
        $this->saveDraft('event', ['venue.mapsUrl' => 'javascript:alert(1)'])->assertSessionHasErrors('venue.mapsUrl');
        $this->saveDraft('gallery', ['items' => [['image' => '01j00000000000000000000000', 'alt' => 'x', 'caption' => null]]])->assertSessionHasErrors('items.0.image');
        $this->saveDraft('gallery', ['items' => array_fill(0, 25, ['image' => null, 'alt' => null])])->assertSessionHasErrors('items');
        $this->saveDraft('game', ['npcLines' => []])->assertSessionHasErrors('npcLines');
        // Unknown keys (e.g. a station position) are dropped: positions and IDs belong to the engine.
        $this->saveDraft('game', ['stations.rsvp.x' => 1, 'stations.secret.title' => 'X'])->assertSessionHasNoErrors();
        $this->assertArrayNotHasKey('x', ContentRevision::sole()->data['stations']['rsvp']);
        $this->assertArrayNotHasKey('secret', ContentRevision::sole()->data['stations']);
        $this->assertSame(1, ContentRevision::count());
    }

    public function test_event_times_are_entered_in_wib_stored_in_utc_and_shown_in_wib(): void
    {
        $this->actingAsAdmin();
        $this->saveDraft('event', ['akad.startsAt' => '2027-01-10T08:00', 'akad.endsAt' => '2027-01-10T10:30', 'venue.name' => 'Gedung Uji',
            'venue.mapsUrl' => 'https://maps.app.goo.gl/abc123'])->assertSessionHasNoErrors();
        $this->assertSame('2027-01-10T01:00:00Z', ContentRevision::sole()->data['akad']['startsAt']);
        $this->publish('event')->assertSessionHasNoErrors();

        $content = $this->script();
        $this->assertSame(['id' => 'akad', 'title' => 'Akad nikah', 'date' => '2027-01-10', 'time' => '08:00', 'endTime' => '10:30', 'place' => 'Masjid Agung Assalaam', 'timeNote' => ''], $content['events'][0]);
        // Official default: Ahad 27 Desember 2026, resepsi 11.00 WIB "sampai selesai" (no invented end time).
        $this->assertSame(['id' => 'resepsi', 'title' => 'Resepsi', 'date' => '2026-12-27', 'time' => '11:00', 'endTime' => '', 'place' => 'Aula Masjid Agung Assalaam', 'timeNote' => 'sampai selesai'], $content['events'][1]);
        $this->get('/admin/content/event')->assertInertia(fn ($page) => $page->component('content/edit')->where('values.akad.startsAt', '2027-01-10T08:00'));
    }

    public function test_stale_editor_cannot_overwrite_or_publish_and_publish_race_has_one_winner(): void
    {
        $this->actingAsAdmin();
        $loaded = $this->lock('couple');
        $this->saveDraft('couple', ['closing' => 'Versi admin A'], $loaded)->assertSessionHasNoErrors();
        $this->saveDraft('couple', ['closing' => 'Versi admin B'], $loaded)->assertSessionHasErrors('lockVersion');
        $this->assertSame('Versi admin A', ContentRevision::sole()->data['closing']);

        $lock = $this->lock('couple');
        $this->publish('couple', $lock)->assertSessionHasNoErrors();
        $this->publish('couple', $lock)->assertSessionHasErrors('lockVersion');
        $this->publish('couple')->assertSessionHasErrors('content'); // nothing left to publish
        $this->assertSame(1, ContentRevision::where('state', 'published')->count());
    }

    public function test_rollback_publishes_a_copy_of_an_older_version_and_keeps_the_current_draft(): void
    {
        $this->actingAsAdmin();
        $this->saveDraft('game', ['stations.rsvp.title' => 'Buku Tamu v1']);
        $this->publish('game');
        $this->saveDraft('game', ['stations.rsvp.title' => 'Buku Tamu v2']);
        $this->publish('game');
        $this->saveDraft('game', ['stations.rsvp.title' => 'Draf v3']);
        $this->assertSame('Buku Tamu v2', $this->script()['stations'][0]['title']);

        $v1 = ContentRevision::where('version', 1)->sole();
        $this->post("/admin/content/game/revisions/{$v1->id}/restore", ['lockVersion' => $this->lock('game')])->assertSessionHasNoErrors();

        $this->assertSame('Buku Tamu v1', $this->script()['stations'][0]['title']);
        $restored = ContentRevision::where('state', 'published')->sole();
        $this->assertSame([4, 1], [$restored->version, $restored->restored_from]);
        $this->assertSame(['archived', 'archived', 'draft', 'published'], ContentRevision::orderBy('version')->pluck('state')->all());
        $this->assertSame('Draf v3', ContentSection::find('game')->draft->data['stations']['rsvp']['title']);

        $draft = ContentRevision::where('state', 'draft')->sole();
        $this->post("/admin/content/game/revisions/{$draft->id}/restore", ['lockVersion' => $this->lock('game')])->assertSessionHasErrors('content');
    }

    public function test_assets_are_validated_and_public_only_once_published(): void
    {
        $this->requiresFfmpeg();
        $this->actingAsAdmin();
        $this->upload('not-media.webm', 'image')->assertStatus(422);
        $this->upload('photo-tiny.png', 'image')->assertStatus(422)->assertJsonPath('code', 'MEDIA_INVALID');
        $this->upload('video.mp4', 'audio')->assertStatus(422);
        $this->upload('photo.png', 'audio')->assertStatus(422);
        config(['wedding.content.images.max_bytes' => 10]);
        $this->upload('photo.png', 'image')->assertStatus(413);
        config(['wedding.content.images.max_bytes' => 600_000]);

        $photo = $this->upload('photo.png', 'image')->assertCreated()->assertJsonPath('data.width', 320)->json('data.id');
        $voice = $this->upload('audio.ogg', 'audio')->assertCreated()->assertJsonPath('data.kind', 'audio')->json('data.id');
        $this->assertMatchesRegularExpression('#^content/[A-Za-z0-9]{40}\.png$#', ContentAsset::find($photo)->storage_key);
        $this->get("/admin/content-assets/{$photo}")->assertOk()->assertHeader('Content-Type', 'image/png');

        $this->saveDraft('gallery', ['items' => [['image' => $photo, 'alt' => 'Foto uji', 'caption' => 'Keterangan']]])->assertSessionHasNoErrors();
        $this->saveDraft('audio', ['lines.l2.audio' => $voice])->assertSessionHasNoErrors();
        $token = $this->previewToken();

        $this->flushHeaders();
        $this->unencryptedCookies = [];
        $this->get("/api/v1/content/assets/{$photo}")->assertNotFound();
        $this->withUnencryptedCookie('jb_preview', $token)->get("/api/v1/content/assets/{$photo}")->assertOk()->assertHeader('Cache-Control', 'no-store, private');

        $this->publish('gallery');
        $this->flushHeaders();
        $this->unencryptedCookies = [];
        $this->get("/api/v1/content/assets/{$photo}")->assertOk()->assertHeader('Cache-Control', 'immutable, max-age=31536000, public');
        $this->get("/api/v1/content/assets/{$voice}")->assertNotFound(); // audio still only in a draft
        $this->assertSame([['src' => "/api/v1/content/assets/{$photo}", 'alt' => 'Foto uji', 'caption' => 'Keterangan']], $this->script()['gallery']);
    }

    public function test_script_is_escaped_and_secret_free(): void
    {
        $admin = $this->actingAsAdmin();
        $this->saveDraft('couple', ['closing' => '</script><script>alert(1)</script>', 'groom.parents' => "Putra dari Bapak A & Ibu B'"]);
        $this->publish('couple');
        $this->flushHeaders();
        $body = (string) $this->get('/api/v1/content/published.js')->getContent();

        $this->assertStringNotContainsString('</script>', $body);
        $this->assertStringContainsString('\u003C\/script\u003E', $body);
        $this->assertStringNotContainsString($admin->email, $body);
        $this->assertStringNotContainsString('author', $body);
        $this->assertSame('</script><script>alert(1)</script>', $this->script()['couple']['closing']);
    }

    public function test_only_admins_reach_the_editor_and_preview(): void
    {
        foreach (['/admin/content/couple', '/admin/content/preview'] as $url) {
            $this->get($url)->assertRedirect('/admin/login');
        }
        $this->put('/admin/content/couple/draft', ['data' => [], 'lockVersion' => 0])->assertRedirect('/admin/login');
        $this->post('/admin/content-assets')->assertRedirect('/admin/login');
        $this->get('/admin/content/unknown')->assertNotFound();
    }

    /** The editor starts from the game's own data files; drift would show admins text guests never saw. */
    public function test_defaults_match_the_games_built_in_data_files(): void
    {
        $game = '/game'; // read-only mount of sites/rifqi-nadzhifah-game/dist in the dev container
        if (! is_file("{$game}/js/data/cerita.js")) {
            $this->markTestSkipped('Game files are not mounted in this environment.');
        }
        $read = fn (string $file) => str_replace(["\'", '’'], ["'", '’'], (string) file_get_contents("{$game}/{$file}"));
        $story = $read('js/data/cerita.js');
        foreach (ContentSchema::CHAPTERS as $id => [$title, $seconds, $text]) {
            $this->assertStringContainsString("id: '{$id}', seconds: {$seconds}, title: '{$title}'", $story);
            $this->assertStringContainsString("text: '{$text}'", $story);
        }
        $stations = $read('js/data/stations.js');
        foreach (ContentSchema::STATIONS as $id => [$title, $subtitle, $dialog, $guard]) {
            $this->assertStringContainsString("id: '{$id}'", $stations);
            $this->assertStringContainsString("title: '{$title}', subtitle: '{$subtitle}', dialogTitle: '{$dialog}'", $stations);
            $guard === null || $this->assertStringContainsString("guard: '{$guard}'", $stations);
        }
        $greeting = $read('js/data/sambutan.js');
        foreach (ContentSchema::GREETING as [$speaker, $text, $audio]) {
            $this->assertStringContainsString("speaker: '{$speaker}', audio: '{$audio}'", $greeting);
            $this->assertStringContainsString($text, $greeting);
        }
        $engine = $read('js/engine/game.js');
        foreach (ContentSchema::NPC_LINES as $line) {
            $this->assertStringContainsString("'{$line}'", $engine);
        }
    }

    /** Phase 6 versions (6 chapters, no place/instagram) stay usable after the Phase 6.1 schema change. */
    public function test_versions_saved_before_new_fields_existed_are_filled_not_rewritten(): void
    {
        $this->actingAsAdmin();
        $old = ContentSchema::defaults('story');
        unset($old['chapters']['lulus'], $old['chapters']['taaruf']);
        $old['chapters']['sd']['title'] = 'Versi lama';
        $legacy = (new ContentRevision)->forceFill(['section' => 'story', 'version' => 1, 'state' => 'archived', 'data' => $old, 'author_id' => auth()->id(), 'published_at' => now()]);
        $legacy->save();

        $this->post("/admin/content/story/revisions/{$legacy->id}/restore", ['lockVersion' => $this->lock('story')])->assertSessionHasNoErrors();
        $chapters = $this->script()['story']['chapters'];
        $this->assertSame(['sd', 'lulus', 'pondok', 'sahabat', 'rasa', 'taaruf', 'bersama', 'nikah'], array_column($chapters, 'id'));
        $this->assertSame('Versi lama', $chapters[0]['title']);
        $this->assertSame('Ta’aruf', $chapters[5]['title']);
        $this->assertArrayNotHasKey('lulus', $legacy->refresh()->data['chapters'], 'the stored old version is never rewritten');

        $couple = ContentSchema::defaults('couple');
        unset($couple['groom']['instagram'], $couple['bride']['instagram']);
        $this->assertSame('rifqimuhammad522', ContentSchema::toForm('couple', $couple)['groom']['instagram']);
        $this->saveDraft('couple', ['groom.instagram' => '@bukan handle'])->assertSessionHasErrors('groom.instagram');
    }

    public function test_editor_shows_built_in_defaults_before_anything_is_published(): void
    {
        $this->actingAsAdmin();
        $this->get('/admin/content/game')->assertOk()->assertInertia(fn ($page) => $page->component('content/edit')
            ->where('values.stations.rsvp.title', 'Buku Tamu')->where('values.npcLines.0.text', 'Wilujeng sumping!')
            ->where('published', null)->where('draft', null)->where('lockVersion', 0));
    }
}
