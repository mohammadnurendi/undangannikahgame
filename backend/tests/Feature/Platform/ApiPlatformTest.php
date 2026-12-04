<?php

namespace Tests\Feature\Platform;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use PDOException;
use RuntimeException;
use Tests\TestCase;

class ApiPlatformTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_reports_database_status_without_internals(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['status' => 'ok', 'checks' => ['database' => 'ok']]);
    }

    public function test_errors_use_one_envelope_with_the_request_id(): void
    {
        $response = $this->getJson('/api/v1/does-not-exist')->assertNotFound();

        $response->assertJsonStructure(['code', 'message', 'requestId'])->assertJsonPath('code', 'NOT_FOUND');
        $this->assertSame($response->headers->get('X-Request-Id'), $response->json('requestId'));
        $this->deleteJson('/api/v1/health')->assertStatus(405)->assertJsonPath('code', 'METHOD_NOT_ALLOWED');
    }

    public function test_unexpected_errors_hide_internal_details(): void
    {
        Route::get('/api/v1/_test/boom', fn () => throw new RuntimeException('SQLSTATE secret path /app/vendor'));

        $response = $this->getJson('/api/v1/_test/boom')->assertStatus(500);

        $response->assertJsonPath('code', 'INTERNAL_ERROR');
        $this->assertStringNotContainsString('secret', $response->getContent());
        $this->assertStringNotContainsString('vendor', $response->getContent());
    }

    public function test_database_lock_contention_becomes_a_retryable_503(): void
    {
        $pdo = new PDOException('Deadlock found');
        $pdo->errorInfo = ['40001', 1213, 'Deadlock found when trying to get lock'];
        Route::get('/api/v1/_test/deadlock', fn () => throw new QueryException('mariadb', 'update x', [], $pdo));

        $this->getJson('/api/v1/_test/deadlock')->assertStatus(503)->assertJsonPath('code', 'SERVICE_BUSY')->assertHeader('Retry-After', '2');
    }

    public function test_security_headers_on_api_and_admin_html(): void
    {
        $api = $this->getJson('/api/v1/health');
        $api->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
            ->assertHeaderMissing('Strict-Transport-Security');

        $html = $this->get('/admin/login');
        $csp = $html->headers->get('Content-Security-Policy');
        preg_match("/'nonce-([^']+)'/", $csp, $nonce);
        $this->assertNotEmpty($nonce[1]);
        $this->assertStringContainsString("frame-ancestors 'none'", $csp);
        $this->assertStringContainsString('nonce="'.$nonce[1].'"', $html->getContent(), 'inline theme script carries the CSP nonce');
        $this->assertStringNotContainsString('unsafe-eval', $csp);
    }

    public function test_oversized_json_body_is_refused(): void
    {
        $guest = $this->startGuestSession();

        $this->asGuest($guest)->postJson('/api/v1/profiles', ['displayName' => str_repeat('a', 17 * 1024), 'avatar' => 'male'])
            ->assertStatus(413)->assertJsonPath('code', 'PAYLOAD_TOO_LARGE');
    }

    public function test_guest_session_creation_is_rate_limited_per_ip(): void
    {
        config(['wedding.guest.rate_limits.session_per_ip_per_minute' => 2]);

        $this->postJson('/api/v1/session')->assertCreated();
        $this->postJson('/api/v1/session')->assertCreated();
        $this->postJson('/api/v1/session')->assertStatus(429)->assertJsonPath('code', 'RATE_LIMITED')->assertHeader('Retry-After');
    }

    public function test_guest_api_is_rate_limited_per_session(): void
    {
        config(['wedding.guest.rate_limits.api_per_session_per_minute' => 3]);
        $guest = $this->startGuestSession();

        foreach (range(1, 3) as $ignored) {
            $this->asGuest($guest)->getJson('/api/v1/profiles')->assertOk();
        }
        $this->asGuest($guest)->getJson('/api/v1/profiles')->assertStatus(429);

        // Another guest behind the same IP is not affected by this guest's limit.
        $other = $this->startGuestSession();
        $this->asGuest($other)->getJson('/api/v1/profiles')->assertOk();
    }
}
