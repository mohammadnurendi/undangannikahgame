<?php

namespace App\Http\Controllers\Admin;

use App\Admin\AuditTrail;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AuditFilters;
use App\Models\AuditLog;
use App\Models\User;
use App\Support\Audit;
use App\Support\Csv;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Read-only by design: there are no update or delete routes for audit records. */
class AuditLogController extends Controller
{
    public function index(AuditFilters $request): Response
    {
        $page = AuditTrail::query($request)->paginate($request->perPage())->withQueryString();

        return Inertia::render('audit-log', [
            'logs' => $page->through(fn (AuditLog $log) => AuditTrail::row($log)),
            'filters' => $request->filters(),
            'admins' => User::orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function export(AuditFilters $request): StreamedResponse
    {
        Audit::record('admin.export', $request->user(), null, ['type' => 'audit_log', 'filters' => $request->filters()]);
        $rows = AuditTrail::query($request)->lazy(500)->map(function (AuditLog $log) {
            $r = AuditTrail::row($log);

            return [$r['id'], GuestController::wib($r['createdAt']), $r['actorType'], $r['adminName'] ?? $r['actorId'], $r['action'],
                trim(($r['targetType'] ?? '').' '.($r['targetId'] ?? '')), $r['ipAddress'], $r['requestId'], json_encode($r['metadata'], JSON_UNESCAPED_UNICODE)];
        });

        return Csv::download(Csv::filename('audit-log'), ['ID', 'Waktu (WIB)', 'Jenis aktor', 'Aktor', 'Aksi', 'Target', 'IP', 'Request ID', 'Metadata'], $rows, $request->delimiter());
    }
}
