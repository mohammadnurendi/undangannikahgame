<?php

namespace App\Http\Controllers\Admin;

use App\Admin\RsvpDirectory;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\GuestProfile;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('reports/index', [
            'counts' => [
                'guests' => GuestProfile::count(),
                'rsvps' => RsvpDirectory::summary()['responses'],
                'auditLogs' => AuditLog::count(),
            ],
            'recentExports' => AuditLog::where('action', 'admin.export')->latest('id')->limit(10)
                ->leftJoin('users as u', 'u.id', '=', 'audit_logs.actor_id')
                ->get(['audit_logs.id', 'audit_logs.metadata', 'audit_logs.created_at', 'u.name as admin_name'])
                ->map(fn (AuditLog $log) => [
                    'id' => $log->id, 'type' => $log->metadata['type'] ?? '-', 'admin' => $log->getAttribute('admin_name'),
                    'createdAt' => $log->created_at->toIso8601ZuluString(),
                ]),
        ]);
    }
}
