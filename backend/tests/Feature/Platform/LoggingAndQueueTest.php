<?php

namespace Tests\Feature\Platform;

use App\Logging\RedactSensitiveData;
use App\Models\AuditLog;
use App\Support\Audit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Monolog\Handler\TestHandler;
use Tests\TestCase;

class LoggingAndQueueTest extends TestCase
{
    use RefreshDatabase;

    public function test_log_records_are_redacted_before_being_written(): void
    {
        // Same tap as the production "json" channel; Log::build() would skip taps, so register a channel.
        config(['logging.channels.redaction_probe' => ['driver' => 'monolog', 'handler' => TestHandler::class, 'tap' => [RedactSensitiveData::class]]]);
        $logger = Log::channel('redaction_probe');

        $logger->warning('login.attempt', [
            'email' => 'admin@example.test',
            'password' => 'rahasia-sekali',
            'nested' => ['session_token' => 'abc', 'X-CSRF-Token' => 'def', 'recovery_code' => 'ghi', 'code' => '123456'],
            'cookie' => 'jb_guest=xyz',
        ]);

        $record = $logger->getLogger()->getHandlers()[0]->getRecords()[0];
        $this->assertSame('admin@example.test', $record->context['email']);
        $this->assertSame('[REDACTED]', $record->context['password']);
        $this->assertSame('[REDACTED]', $record->context['cookie']);
        foreach (['session_token', 'X-CSRF-Token', 'recovery_code', 'code'] as $key) {
            $this->assertSame('[REDACTED]', $record->context['nested'][$key], $key);
        }
        $this->assertStringNotContainsString('rahasia', json_encode($record->toArray()));
    }

    public function test_audit_metadata_is_redacted_too(): void
    {
        Audit::record('test.event', null, null, ['email' => 'a@example.test', 'password' => 'x', 'api_key' => 'y']);

        $this->assertSame(['email' => 'a@example.test', 'password' => '[REDACTED]', 'api_key' => '[REDACTED]'], AuditLog::sole()->metadata);
    }

    public function test_database_queue_stores_and_runs_jobs_after_commit(): void
    {
        $this->assertTrue(config('queue.connections.database.after_commit'));

        dispatch(fn () => Cache::put('queue-probe', 'ran', 60))->onConnection('database');
        $this->assertSame(1, DB::table('jobs')->count());

        Artisan::call('queue:work', ['connection' => 'database', '--once' => true, '--stop-when-empty' => true]);

        $this->assertSame(0, DB::table('jobs')->count());
        $this->assertSame(0, DB::table('failed_jobs')->count());
        $this->assertSame('ran', Cache::get('queue-probe'));
    }
}
