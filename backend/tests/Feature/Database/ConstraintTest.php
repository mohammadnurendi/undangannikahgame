<?php

namespace Tests\Feature\Database;

use App\Actions\Guest\CreateGuestProfile;
use App\Guest\GuestSessions;
use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\IdempotencyKey;
use App\Models\WeddingSetting;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use LogicException;
use RuntimeException;
use Tests\TestCase;

class ConstraintTest extends TestCase
{
    use RefreshDatabase;

    public function test_session_token_hash_is_unique(): void
    {
        BrowserSession::create(['token_hash' => str_repeat('a', 64), 'last_seen_at' => now(), 'expires_at' => now()->addDay()]);

        $this->expectException(UniqueConstraintViolationException::class);
        BrowserSession::create(['token_hash' => str_repeat('a', 64), 'last_seen_at' => now(), 'expires_at' => now()->addDay()]);
    }

    public function test_profile_must_reference_an_existing_session(): void
    {
        $this->expectException(QueryException::class);
        GuestProfile::forceCreate(['browser_session_id' => (string) Str::ulid(), 'display_name' => 'Yatim', 'avatar' => 'male']);
    }

    public function test_session_with_profiles_cannot_be_deleted(): void
    {
        [$session] = app(GuestSessions::class)->start();
        app(CreateGuestProfile::class)->handle($session, 'Tamu', 'male');

        // active_profile_id is nulled by FK, but guest_profiles RESTRICT keeps guest data safe.
        $this->expectException(QueryException::class);
        $session->delete();
    }

    public function test_idempotency_scope_and_key_are_unique(): void
    {
        $row = ['scope' => 's', 'idempotency_key' => 'abcdefgh', 'request_hash' => str_repeat('0', 64), 'status' => 'processing', 'expires_at' => now()->addDay()];
        IdempotencyKey::create($row);

        $this->expectException(UniqueConstraintViolationException::class);
        IdempotencyKey::create($row);
    }

    public function test_avatar_enum_rejects_unknown_values_in_strict_mode(): void
    {
        [$session] = app(GuestSessions::class)->start();

        $this->expectException(QueryException::class);
        GuestProfile::forceCreate(['browser_session_id' => $session->id, 'display_name' => 'X', 'avatar' => 'robot']);
    }

    public function test_audit_log_is_append_only(): void
    {
        $log = AuditLog::create(['actor_type' => 'system', 'action' => 'test.created']);

        try {
            $log->update(['action' => 'test.changed']);
            $this->fail('update should be refused');
        } catch (LogicException) {
        }

        $this->expectException(LogicException::class);
        $log->delete();
    }

    public function test_default_rsvp_party_size_setting_is_seeded_by_migration(): void
    {
        $this->assertSame(5, WeddingSetting::where('key', 'rsvp.max_party_size')->value('value'));
    }

    public function test_profile_creation_rolls_back_completely_when_a_later_step_fails(): void
    {
        [$session] = app(GuestSessions::class)->start();
        AuditLog::creating(fn () => throw new RuntimeException('audit storage unavailable'));

        try {
            app(CreateGuestProfile::class)->handle($session, 'Tamu Gagal', 'female');
            $this->fail('expected failure');
        } catch (RuntimeException) {
        }

        $this->assertSame(0, GuestProfile::count());
        $this->assertSame(0, $session->refresh()->profiles_created);
        $this->assertNull($session->active_profile_id);
    }
}
