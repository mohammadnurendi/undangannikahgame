<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Support\Audit;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;

/**
 * Blocking is enforced by the guest API (profile: 403 PROFILE_BLOCKED; session: 403 SESSION_BLOCKED),
 * never only shown in the UI. Nothing is deleted; unblocking restores access.
 */
class GuestBlockController extends Controller
{
    public function blockProfile(Request $request, GuestProfile $profile): RedirectResponse
    {
        $reason = $this->reason($request);
        $profile->forceFill(['blocked_at' => now(), 'blocked_by' => $request->user()->id, 'block_reason' => $reason])->save();
        Audit::record('admin.profile_blocked', $request->user(), $profile, ['reason' => $reason]);

        return $this->done('Profil diblokir. Tamu tidak bisa lagi memakai profil ini.');
    }

    public function unblockProfile(Request $request, GuestProfile $profile): RedirectResponse
    {
        $profile->forceFill(['blocked_at' => null, 'blocked_by' => null, 'block_reason' => null])->save();
        Audit::record('admin.profile_unblocked', $request->user(), $profile);

        return $this->done('Blokir profil dibuka.');
    }

    public function blockSession(Request $request, BrowserSession $session): RedirectResponse
    {
        $reason = $this->reason($request);
        $session->forceFill(['blocked_at' => now(), 'blocked_by' => $request->user()->id, 'block_reason' => $reason])->save();
        $affected = $session->profiles()->count();
        Audit::record('admin.session_blocked', $request->user(), $session, ['reason' => $reason, 'profiles_affected' => $affected]);

        return $this->done("Sesi browser diblokir. {$affected} profil di sesi ini tidak bisa dipakai.");
    }

    public function unblockSession(Request $request, BrowserSession $session): RedirectResponse
    {
        $session->forceFill(['blocked_at' => null, 'blocked_by' => null, 'block_reason' => null])->save();
        Audit::record('admin.session_unblocked', $request->user(), $session);

        return $this->done('Blokir sesi browser dibuka.');
    }

    private function reason(Request $request): ?string
    {
        return $request->validate(['reason' => ['nullable', 'string', 'max:200', 'regex:/^[^\p{Cc}]*$/u']])['reason'] ?? null;
    }

    private function done(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }
}
