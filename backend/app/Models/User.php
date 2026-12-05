<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property string $role owner|developer
 * @property string|null $google_sub
 * @property string|null $google_email
 * @property Carbon|null $google_linked_at
 * @property bool $must_change_password
 * @property Carbon|null $last_login_at
 * @property Carbon|null $email_verified_at
 * @property string|null $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'google_sub'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, TwoFactorAuthenticatable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    /** Every admin account (bride, groom, developer); payment destination approval is owner-only (isOwner). */
    public function isAdmin(): bool
    {
        return in_array($this->role, ['owner', 'developer'], true);
    }

    /** Bride or groom: the only accounts that may approve where gift money goes. */
    public function isOwner(): bool
    {
        return $this->role === 'owner';
    }

    /** False for Google-only admins: the password + TOTP fallback is not set up. */
    public function hasPassword(): bool
    {
        return $this->password !== null && $this->password !== '';
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'must_change_password' => 'boolean',
            'last_login_at' => 'datetime',
            'google_linked_at' => 'datetime',
        ];
    }
}
