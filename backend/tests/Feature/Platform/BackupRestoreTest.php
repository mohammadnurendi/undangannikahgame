<?php

namespace Tests\Feature\Platform;

use App\Actions\Guest\CreateGuestProfile;
use App\Guest\GuestSessions;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

/** Restore drill on isolated test databases only (wedding_testing → wedding_restore_drill). */
class BackupRestoreTest extends TestCase
{
    use DatabaseTruncation;

    protected $exceptTables = ['wedding_settings'];

    protected function setUp(): void
    {
        parent::setUp();
        // DatabaseTruncation only truncates before a test; also clean up after, so committed
        // rows never leak into later RefreshDatabase tests.
        $this->beforeApplicationDestroyed(fn () => $this->truncateTablesForAllConnections());
    }

    public function test_backup_can_be_restored_into_an_empty_database_with_identical_data(): void
    {
        [$session] = app(GuestSessions::class)->start();
        app(CreateGuestProfile::class)->handle($session, 'Tamu Cadangan', 'female');
        app(CreateGuestProfile::class)->handle($session, 'Tamu Kedua', 'male');

        $tables = ['browser_sessions', 'guest_profiles', 'audit_logs', 'wedding_settings', 'migrations'];
        // Snapshot before the backup: the command itself appends an audit row after dumping.
        $before = collect($tables)->mapWithKeys(fn ($t) => [$t => DB::selectOne("CHECKSUM TABLE `{$t}`")->Checksum]);

        $exit = Artisan::call('wedding:backup-database', ['--database' => 'wedding_testing']);
        $file = trim(Artisan::output()); // fetch() empties the buffer, so read it once
        $this->assertSame(0, $exit, $file);
        $this->beforeApplicationDestroyed(fn () => is_file($file) && unlink($file)); // always remove the dump, even on failure
        $this->assertFileExists($file);
        $this->assertSame('0600', substr(sprintf('%o', fileperms($file)), -4));

        $db = config('database.connections.mariadb');
        $restore = Process::env(['MYSQL_PWD' => $db['password']])->input(gzdecode(file_get_contents($file)))->timeout(120)
            ->run(['mariadb', '--skip-ssl-verify-server-cert', '--host='.$db['host'], '--user='.$db['username'], 'wedding_restore_drill']);
        $this->assertTrue($restore->successful(), $restore->errorOutput());

        config(['database.connections.drill' => [...$db, 'database' => 'wedding_restore_drill']]);
        foreach ($tables as $table) {
            $restored = DB::connection('drill')->selectOne("CHECKSUM TABLE `{$table}`")->Checksum;
            $this->assertSame($before[$table], $restored, "table {$table} differs after restore");
        }
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'system.database_backup')->count());
        $this->assertSame(2, DB::connection('drill')->table('guest_profiles')->count());

    }
}
