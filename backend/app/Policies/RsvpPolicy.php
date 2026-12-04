<?php

namespace App\Policies;

use App\Models\User;

/** Dashboard authorization for Rsvp. Guests (BrowserSession) never pass: only admin users do. */
class RsvpPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user): bool
    {
        return $user->isAdmin();
    }

    public function export(User $user): bool
    {
        return $user->isAdmin();
    }
}
