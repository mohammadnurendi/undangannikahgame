<?php

namespace App\Console\Commands;

use App\Http\Controllers\Auth\DevLoginController;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * Adds an admin to the whitelist (max 3). By default the account signs in with Google only: the
 * first Google sign-in with this verified email links the account to its Google `sub`.
 * --with-password also issues a one-time password for the optional password + TOTP fallback.
 */
class CreateAdmin extends Command
{
    protected $signature = 'admin:create {email} {--name= : Display name} {--role=owner : owner or developer} {--with-password : Also issue a one-time password for the password + TOTP fallback}';

    protected $description = 'Whitelist one of the three admin accounts (Google sign-in; optional password fallback)';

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
        // The local-only test account (APP_ENV=local) does not take one of the three real slots.
        $devEmail = DevLoginController::available() ? strtolower((string) config('wedding.dev_login.email')) : null;
        $isDevAccount = $devEmail !== null && $data['email'] === $devEmail;
        if (! $isDevAccount && User::when($devEmail, fn ($q) => $q->where('email', '!=', $devEmail))->count() >= $max) {
            $this->error("Batas {$max} akun admin sudah tercapai.");

            return self::FAILURE;
        }

        $withPassword = (bool) $this->option('with-password');
        $password = $withPassword ? Str::password(24) : null;
        $user = User::forceCreate([...$data, 'password' => $password, 'must_change_password' => $withPassword]);
        Audit::record('admin.account_created', null, $user, ['role' => $data['role'], 'via' => 'cli', 'password_fallback' => $withPassword]);

        $this->info("Akun admin {$user->email} ({$user->role}) masuk whitelist.");
        $this->line('Login: "Masuk dengan Google" memakai akun Google dengan email ini (email harus terverifikasi di Google).');
        if ($password !== null) {
            $this->line('Kata sandi sementara cadangan (hanya ditampilkan sekali): '.$password);
            $this->warn('Serahkan lewat saluran aman. Login dengan kata sandi mewajibkan ganti kata sandi lalu 2FA.');
        }

        return self::SUCCESS;
    }
}
