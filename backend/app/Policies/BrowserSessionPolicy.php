<?php

namespace App\Policies;

use App\Models\User;

/** Dashboard authorization for BrowserSession. Guests (BrowserSession) never pass: only admin users do. */
class BrowserSessionPolicy
{
    public function block(User $user): bool
    {
        return $user->isAdmin();
    }
}
