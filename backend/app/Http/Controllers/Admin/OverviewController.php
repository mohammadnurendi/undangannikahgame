<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\GuestProfile;
use App\Models\User;
use Inertia\Inertia;
use Inertia\Response;

/** Phase 1 overview: only counts that already exist in the database. */
class OverviewController extends Controller
{
    public function __invoke(): Response
    {
        return Inertia::render('dashboard', [
            'stats' => [
                'guestProfiles' => GuestProfile::count(),
                'browserSessions' => BrowserSession::count(),
                'profilesLast24h' => GuestProfile::where('created_at', '>=', now()->subDay())->count(),
                'admins' => User::count(),
                'adminsWithTwoFactor' => User::whereNotNull('two_factor_confirmed_at')->count(),
            ],
            'recentActivity' => AuditLog::latest('id')->limit(8)->get(['id', 'actor_type', 'action', 'created_at']),
        ]);
    }
}
