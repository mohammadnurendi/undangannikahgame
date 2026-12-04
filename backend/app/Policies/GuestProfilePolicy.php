<?php

namespace App\Policies;

use App\Models\User;

/** Dashboard authorization for GuestProfile. Guests (BrowserSession) never pass: only admin users do. */
class GuestProfilePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user): bool
    {
        return $user->isAdmin();
    }

    public function block(User $user): bool
    {
        return $user->isAdmin();
    }

    public function export(User $user): bool
    {
        return $user->isAdmin();
    }
}
