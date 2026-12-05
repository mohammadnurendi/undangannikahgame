<?php

namespace App\Policies;

use App\Models\User;

/**
 * Gifts: every admin operates them (review, cash, corrections, payouts). Where the money goes — the recipient
 * bank account — is approved only by an owner (bride/groom) other than the proposer (RecipientAccounts).
 */
class GiftPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdmin();
    }

    public function view(User $user): bool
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

    public function approveRecipient(User $user): bool
    {
        return $user->isOwner();
    }
}
