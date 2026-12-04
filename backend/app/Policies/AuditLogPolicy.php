<?php

namespace App\Policies;

use App\Models\User;

/** Dashboard authorization for AuditLog. Guests (BrowserSession) never pass: only admin users do. */
class AuditLogPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function export(User $user): bool
    {
        return $user->isAdmin();
    }
}
