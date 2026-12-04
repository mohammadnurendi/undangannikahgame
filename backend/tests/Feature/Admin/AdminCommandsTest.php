<?php

namespace Tests\Feature\Admin;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminCommandsTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_create_with_password_fallback_issues_a_one_time_argon2id_password(): void
    {
        $exit = Artisan::call('admin:create', ['email' => 'Rifqi@Example.TEST', '--name' => 'Rifqi', '--role' => 'owner', '--with-password' => true]);
        $output = Artisan::output();

        $this->assertSame(0, $exit);
        $user = User::sole();
        $this->assertSame('rifqi@example.test', $user->email);
        $this->assertSame('owner', $user->role);
        $this->assertTrue($user->must_change_password);
        $this->assertNull($user->two_factor_confirmed_at);
        $this->assertStringStartsWith('$argon2id$', $user->password);

        preg_match('/sekali\): (\S+)/', $output, $match);
        $this->assertGreaterThanOrEqual(24, strlen($match[1]));
        $this->assertTrue(password_verify($match[1], $user->password));
        $this->assertStringNotContainsString($match[1], json_encode(AuditLog::all()->toArray()), 'password never reaches the audit log');
    }

    public function test_admin_create_refuses_duplicates_invalid_roles_and_a_fourth_account(): void
    {
        $this->assertSame(0, Artisan::call('admin:create', ['email' => 'a@example.test', '--name' => 'A']));
        $this->assertSame(1, Artisan::call('admin:create', ['email' => 'a@example.test', '--name' => 'A2']));
        $this->assertSame(1, Artisan::call('admin:create', ['email' => 'b@example.test', '--name' => 'B', '--role' => 'superadmin']));
        $this->assertSame(0, Artisan::call('admin:create', ['email' => 'b@example.test', '--name' => 'B', '--role' => 'developer']));
        $this->assertSame(0, Artisan::call('admin:create', ['email' => 'c@example.test', '--name' => 'C']));

        $this->assertSame(1, Artisan::call('admin:create', ['email' => 'd@example.test', '--name' => 'D']));
        $this->assertSame(3, User::count());
    }

    public function test_reset_password_and_reset_2fa_end_every_session(): void
    {
        $user = User::factory()->withTwoFactor()->create();
        DB::table('sessions')->insert(['id' => 'device-1', 'user_id' => $user->id, 'payload' => '', 'last_activity' => time()]);

        $this->assertSame(0, Artisan::call('admin:reset-password', ['email' => $user->email, '--force' => true]));
        $this->assertTrue($user->refresh()->must_change_password);
        $this->assertSame(0, DB::table('sessions')->count());

        $this->assertSame(0, Artisan::call('admin:reset-2fa', ['email' => $user->email, '--force' => true]));
        $user->refresh();
        $this->assertNull($user->two_factor_secret);
        $this->assertNull($user->two_factor_confirmed_at);
        $this->assertSame(2, AuditLog::whereIn('action', ['admin.password_reset', 'admin.2fa_reset'])->count());
    }
}
