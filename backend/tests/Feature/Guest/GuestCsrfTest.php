<?php

namespace Tests\Feature\Guest;

use App\Models\GuestProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GuestCsrfTest extends TestCase
{
    use RefreshDatabase;

    private const BODY = ['displayName' => 'Tamu', 'avatar' => 'male'];

    public function test_write_without_csrf_header_is_rejected(): void
    {
        $guest = $this->startGuestSession();

        $this->withUnencryptedCookie('jb_guest', $guest['token'])->postJson('/api/v1/profiles', self::BODY)
            ->assertStatus(419)->assertJsonPath('code', 'CSRF_TOKEN_MISMATCH');
        $this->assertSame(0, GuestProfile::count());
    }

    public function test_csrf_token_of_another_session_is_rejected(): void
    {
        $guest = $this->startGuestSession();
        $other = $this->startGuestSession();

        $this->withUnencryptedCookie('jb_guest', $guest['token'])->withHeader('X-CSRF-Token', $other['csrf'])
            ->postJson('/api/v1/profiles', self::BODY)->assertStatus(419);
    }

    public function test_cross_site_fetch_metadata_is_rejected_even_with_a_valid_token(): void
    {
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('Sec-Fetch-Site', 'cross-site')->postJson('/api/v1/profiles', self::BODY)
            ->assertForbidden()->assertJsonPath('code', 'ORIGIN_NOT_ALLOWED');
        $this->asGuest($guest)->withHeader('Sec-Fetch-Site', 'same-site')->postJson('/api/v1/profiles', self::BODY)
            ->assertForbidden();
    }

    public function test_foreign_origin_is_rejected_and_own_origin_accepted(): void
    {
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->withHeader('Origin', 'https://evil.example')->postJson('/api/v1/profiles', self::BODY)->assertForbidden();
        $this->asGuest($guest)->withHeader('Origin', 'http://localhost:8000')->postJson('/api/v1/profiles', self::BODY)->assertCreated();
        $this->asGuest($guest)->withHeader('Sec-Fetch-Site', 'same-origin')->postJson('/api/v1/profiles', ['displayName' => 'Dua', 'avatar' => 'male'])->assertCreated();
    }

    public function test_session_creation_from_another_site_is_rejected(): void
    {
        // Prevents a third-party page from silently swapping the visitor's guest session.
        $this->withHeader('Origin', 'https://evil.example')->postJson('/api/v1/session')->assertForbidden();
        $this->withHeader('Sec-Fetch-Site', 'cross-site')->postJson('/api/v1/session')->assertForbidden();
    }

    public function test_reads_do_not_need_a_csrf_token(): void
    {
        $guest = $this->startGuestSession();

        $this->withUnencryptedCookie('jb_guest', $guest['token'])->getJson('/api/v1/profiles')->assertOk();
    }
}
