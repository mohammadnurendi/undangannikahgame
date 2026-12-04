<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Recovery when an admin's Google account is lost or replaced: the next verified sign-in with the registered email links again. */
class UnlinkGoogle extends Command
{
    protected $signature = 'admin:unlink-google {email} {--force : Skip the confirmation prompt}';

    protected $description = 'Remove the Google link of an admin and sign them out everywhere';

    public function handle(): int
    {
        $user = User::where('email', Str::lower((string) $this->argument('email')))->first();
        if ($user === null) {
            $this->error('Admin tidak ditemukan.');

            return self::FAILURE;
        }
        if (! $this->option('force') && ! $this->confirm("Lepas tautan Google milik {$user->email}? Pastikan identitasnya sudah diverifikasi langsung.")) {
            return self::FAILURE;
        }

        $user->forceFill(['google_sub' => null, 'google_email' => null, 'google_linked_at' => null])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        Audit::record('admin.google_unlinked', null, $user, ['via' => 'cli']);

        $this->info('Tautan Google dilepas. Login Google berikutnya dengan email terdaftar (terverifikasi) akan menautkan ulang.');

        return self::SUCCESS;
    }
}
