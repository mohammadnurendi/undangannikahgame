<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Replaces e-mail password reset: issues a new one-time password and ends all sessions. */
class ResetAdminPassword extends Command
{
    protected $signature = 'admin:reset-password {email} {--force : Skip the confirmation prompt}';

    protected $description = 'Issue a new one-time password for an admin and sign them out everywhere';

    public function handle(): int
    {
        $user = User::where('email', Str::lower((string) $this->argument('email')))->first();
        if ($user === null) {
            $this->error('Admin tidak ditemukan.');

            return self::FAILURE;
        }

        if (! $this->option('force') && ! $this->confirm("Reset kata sandi {$user->email}? Semua sesinya akan diakhiri. Pastikan identitasnya sudah diverifikasi langsung.")) {
            return self::FAILURE;
        }

        $password = Str::password(24);
        $user->forceFill(['password' => $password, 'must_change_password' => true, 'remember_token' => Str::random(60)])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        Audit::record('admin.password_reset', null, $user, ['via' => 'cli']);

        $this->line('Kata sandi sementara (hanya ditampilkan sekali): '.$password);

        return self::SUCCESS;
    }
}
