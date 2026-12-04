<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * Bootstraps an admin account with a random one-time password (shown once, never stored in Git).
 * The admin must replace it and enrol TOTP before any dashboard data is reachable.
 */
class CreateAdmin extends Command
{
    protected $signature = 'admin:create {email} {--name= : Display name} {--role=owner : owner or developer}';

    protected $description = 'Create one of the three admin accounts with a one-time password';

    public function handle(): int
    {
        $data = [
            'email' => Str::lower((string) $this->argument('email')),
            'name' => (string) ($this->option('name') ?: $this->ask('Nama tampilan')),
            'role' => (string) $this->option('role'),
        ];

        $validator = Validator::make($data, [
            'email' => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
            'name' => ['required', 'string', 'max:100'],
            'role' => ['required', 'in:owner,developer'],
        ]);
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $max = config('wedding.admin.max_accounts');
        if (User::count() >= $max) {
            $this->error("Batas {$max} akun admin sudah tercapai.");

            return self::FAILURE;
        }

        $password = Str::password(24);
        $user = User::forceCreate([...$data, 'password' => $password, 'must_change_password' => true]);
        Audit::record('admin.account_created', null, $user, ['role' => $data['role'], 'via' => 'cli']);

        $this->info("Akun admin {$user->email} ({$user->role}) dibuat.");
        $this->line('Kata sandi sementara (hanya ditampilkan sekali): '.$password);
        $this->warn('Serahkan lewat saluran aman. Saat login pertama, admin wajib mengganti kata sandi lalu mengaktifkan 2FA.');

        return self::SUCCESS;
    }
}
