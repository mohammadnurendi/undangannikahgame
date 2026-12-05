<?php

namespace Tests\Feature\Memory;

use App\Models\AuditLog;
use App\Models\GuestProfile;
use App\Models\Memory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MediaFixtures;
use Tests\TestCase;

/** "Doa-doa Baik": only consented, visible text wishes are public, with safe fields only. */
class PublicWishesTest extends TestCase
{
    use MediaFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
    }

    /** @return array<string, mixed> */
    private function guestWith(string $name, string $text, ?bool $public): array
    {
        $guest = $this->startGuestSession();
        $guest['profileId'] = $this->createProfile($guest, $name)->json('data.id');
        $body = ['text' => $text, 'consent' => true] + ($public === null ? [] : ['public' => $public]);
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'wish-'.md5($name))->putJson('/api/v1/me/memories/text', $body)->assertOk();

        return $guest;
    }

    public function test_only_consented_visible_text_wishes_are_public_with_safe_fields(): void
    {
        $this->guestWith('Tamu Publik', '<script>alert(1)</script> Barakallah!', true);
        $this->guestWith('Tamu Pribadi', 'Hanya untuk pengantin', false);
        $this->guestWith('Tamu Lama', 'Ucapan lama tanpa pilihan publik', null);
        $blocked = $this->guestWith('Tamu Diblokir', 'Tidak boleh tampil', true);
        GuestProfile::whereKey($blocked['profileId'])->update(['blocked_at' => now()]);

        $res = $this->getJson('/api/v1/wishes')->assertOk();
        $this->assertStringContainsString('no-store', (string) $res->headers->get('Cache-Control'));
        $this->assertSame(1, $res->json('total'));
        $this->assertSame(['name', 'avatar', 'text', 'at'], array_keys($res->json('data.0')));
        $this->assertSame('Tamu Publik', $res->json('data.0.name'));
        // Returned as data, never as HTML: the game renders it with textContent.
        $this->assertSame('<script>alert(1)</script> Barakallah!', $res->json('data.0.text'));
        $this->assertStringNotContainsString((string) $blocked['profileId'], (string) $res->getContent());

        // Admin hides it: gone from the public list, and the change is audited.
        $this->actingAsAdmin();
        $memory = Memory::where('kind', 'text')->whereNotNull('public_at')->whereHas('guestProfile', fn ($q) => $q->where('display_name', 'Tamu Publik'))->firstOrFail();
        $this->post("/admin/memories/item/{$memory->id}/hidden", ['value' => true])->assertRedirect();
        $this->assertSame(0, $this->getJson('/api/v1/wishes')->json('total'));
        $this->assertTrue(AuditLog::where('action', 'admin.wish_visibility')->exists());
    }

    public function test_a_revision_without_consent_makes_the_wish_private_again(): void
    {
        $guest = $this->guestWith('Tamu Ragu', 'Versi pertama', true);
        $this->assertSame(1, $this->getJson('/api/v1/wishes')->json('total'));
        $this->asGuest($guest)->withHeader('Idempotency-Key', 'wish-revisi-0001')->putJson('/api/v1/me/memories/text', ['text' => 'Versi kedua', 'consent' => true])->assertOk();
        $this->assertSame(0, $this->getJson('/api/v1/wishes')->json('total'));
    }

    public function test_newest_first_ten_per_page_and_never_voice_or_video(): void
    {
        $this->requiresFfmpeg();
        foreach (range(1, 11) as $i) {
            $this->travel(1)->minutes();
            $this->guestWith("Tamu {$i}", "Doa ke-{$i}", true);
        }
        $voice = $this->guestWith('Tamu Suara', 'teks juga', false);
        $this->asGuest($voice)->withHeaders(['Idempotency-Key' => 'media-key-0001', 'Accept' => 'application/json'])
            ->post('/api/v1/me/memories/audio', ['file' => $this->mediaUpload('audio.ogg'), 'consent' => '1'])->assertOk();

        $first = $this->getJson('/api/v1/wishes')->assertOk();
        $this->assertSame(11, $first->json('total'));
        $this->assertCount(10, $first->json('data'));
        $this->assertSame('Tamu 11', $first->json('data.0.name'));
        $this->assertSame(2, $first->json('nextPage'));
        $second = $this->getJson('/api/v1/wishes?page=2')->assertOk();
        $this->assertSame(['Tamu 1'], array_column($second->json('data'), 'name'));
        $this->assertNull($second->json('nextPage'));
        $this->assertStringNotContainsString('/media', (string) $first->getContent().$second->getContent());
    }
}
