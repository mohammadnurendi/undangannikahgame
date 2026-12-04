<?php

namespace App\Policies;

use App\Models\User;

/** Dashboard authorization for WeddingSetting. Guests (BrowserSession) never pass: only admin users do. */
class WeddingSettingPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function update(User $user): bool
    {
        return $user->isAdmin();
    }
}
