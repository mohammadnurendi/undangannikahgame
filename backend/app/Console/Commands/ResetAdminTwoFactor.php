<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Recovery path when an admin lost both the authenticator device and the recovery codes. */
class ResetAdminTwoFactor extends Command
{
    protected $signature = 'admin:reset-2fa {email} {--force : Skip the confirmation prompt}';

    protected $description = 'Remove an admin\'s 2FA so they must enrol again at next login';

    public function handle(): int
    {
        $user = User::where('email', Str::lower((string) $this->argument('email')))->first();
        if ($user === null) {
            $this->error('Admin tidak ditemukan.');

            return self::FAILURE;
        }
        if (! $this->option('force') && ! $this->confirm("Hapus 2FA milik {$user->email}? Pastikan identitasnya sudah diverifikasi langsung.")) {
            return self::FAILURE;
        }

        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        Audit::record('admin.2fa_reset', null, $user, ['via' => 'cli']);

        $this->info('2FA dihapus. Admin wajib mendaftarkan ulang 2FA saat login berikutnya.');

        return self::SUCCESS;
    }
}
