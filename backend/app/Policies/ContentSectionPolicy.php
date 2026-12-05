<?php

namespace App\Policies;

use App\Models\User;

/** Invitation content: every admin edits, previews and publishes. Bank details are not content (Pencairan Dana). */
class ContentSectionPolicy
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
