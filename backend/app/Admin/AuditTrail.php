<?php

namespace App\Admin;

use App\Http\Requests\Admin\AuditFilters;
use App\Http\Requests\Admin\ListFilters;
use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Builder;

class AuditTrail
{
    /** @return Builder<AuditLog> */
    public static function query(AuditFilters $request): Builder
    {
        $f = $request->validated();
        [$from, $to] = $request->utcRange();

        $query = AuditLog::query()->leftJoin('users as u', function ($join) {
            $join->on('u.id', '=', 'audit_logs.actor_id')->where('audit_logs.actor_type', '=', 'admin');
        })->select(['audit_logs.*', 'u.name as admin_name']);

        if ($q = trim((string) ($f['q'] ?? ''))) {
            $like = ListFilters::like($q);
            $query->where(fn (Builder $w) => $w->where('audit_logs.action', 'like', $like)
                ->orWhere('audit_logs.target_id', 'like', $like)->orWhere('audit_logs.actor_id', 'like', $like)
                ->orWhere('audit_logs.request_id', $q)->orWhere('audit_logs.ip_address', $q));
        }
        isset($f['action']) && $query->where('audit_logs.action', 'like', addcslashes($f['action'], '\\%_').'%');
        isset($f['actor_type']) && $query->where('audit_logs.actor_type', $f['actor_type']);
        isset($f['admin_id']) && $query->where('audit_logs.actor_type', 'admin')->where('audit_logs.actor_id', (string) $f['admin_id']);
        $from && $query->where('audit_logs.created_at', '>=', $from);
        $to && $query->where('audit_logs.created_at', '<', $to);

        return $query->orderByDesc('audit_logs.id');
    }

    /** @return array<string, mixed> */
    public static function row(AuditLog $log): array
    {
        return [
            'id' => $log->id,
            'actorType' => $log->actor_type,
            'actorId' => $log->actor_id,
            'adminName' => $log->getAttribute('admin_name'),
            'action' => $log->action,
            'targetType' => $log->target_type,
            'targetId' => $log->target_id,
            'ipAddress' => $log->ip_address,
            'requestId' => $log->request_id,
            'metadata' => $log->metadata,
            'createdAt' => $log->created_at->toIso8601ZuluString(),
        ];
    }
}
