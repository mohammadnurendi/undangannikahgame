<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        $validated = $request->validate(['action' => ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9_.]+$/']]);

        $logs = AuditLog::query()
            ->when($validated['action'] ?? null, fn ($query, $action) => $query->where('action', 'like', $action.'%'))
            ->latest('id')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('audit-log', ['logs' => $logs, 'filters' => ['action' => $validated['action'] ?? '']]);
    }
}
