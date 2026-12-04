<?php

namespace Tests\Feature\Database;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/** Runs real DDL on MariaDB, so it cannot sit inside a RefreshDatabase transaction. */
class MigrationTest extends TestCase
{
    private const PHASE1_TABLES = ['users', 'sessions', 'cache', 'jobs', 'failed_jobs', 'browser_sessions', 'guest_profiles', 'audit_logs', 'idempotency_keys', 'wedding_settings'];

    public function test_fresh_migration_rollback_and_reapply_on_mariadb(): void
    {
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]));
        foreach (self::PHASE1_TABLES as $table) {
            $this->assertTrue(Schema::hasTable($table), "missing table {$table}");
        }

        // Roll back the five project migrations, then apply them again.
        $this->assertSame(0, Artisan::call('migrate:rollback', ['--step' => 5, '--force' => true]));
        $this->assertFalse(Schema::hasTable('guest_profiles'));
        $this->assertFalse(Schema::hasColumn('users', 'role'));

        $this->assertSame(0, Artisan::call('migrate', ['--force' => true]));
        $this->assertTrue(Schema::hasTable('guest_profiles'));
        $this->assertTrue(Schema::hasColumn('users', 'must_change_password'));
    }

    public function test_tables_are_innodb_utf8mb4_and_connection_is_utc(): void
    {
        $rows = DB::select(
            'SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('.implode(',', array_fill(0, count(self::PHASE1_TABLES), '?')).')',
            self::PHASE1_TABLES,
        );

        $this->assertCount(count(self::PHASE1_TABLES), $rows);
        foreach ($rows as $row) {
            $this->assertSame('InnoDB', $row->ENGINE, $row->TABLE_NAME);
            $this->assertSame('utf8mb4_unicode_ci', $row->TABLE_COLLATION, $row->TABLE_NAME);
        }

        $this->assertSame('+00:00', DB::selectOne('SELECT @@session.time_zone AS tz')->tz);
        $this->assertStringContainsString('MariaDB', DB::selectOne('SELECT VERSION() AS v')->v);
    }
}
