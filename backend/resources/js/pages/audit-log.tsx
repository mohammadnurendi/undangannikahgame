import { Head } from '@inertiajs/react';
import { Eye, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { DataPagination } from '@/components/data-pagination';
import { DateRange } from '@/components/date-range';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { FilterToolbar } from '@/components/filter-toolbar';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useQueryFilters } from '@/hooks/use-query-filters';
import { actionLabel, ACTOR_LABELS, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/lib/labels';
import { index } from '@/routes/audit-log';
import { auditLog as exportAuditLog } from '@/routes/exports';

type Log = {
    id: number;
    actorType: string;
    actorId: string | null;
    adminName: string | null;
    action: string;
    targetType: string | null;
    targetId: string | null;
    ipAddress: string | null;
    requestId: string | null;
    metadata: Record<string, unknown> | null;
    createdAt: string;
};
type Filters = {
    q?: string;
    action?: string;
    actor_type?: string;
    admin_id?: string;
    from?: string;
    to?: string;
    per_page?: string;
};

const ACTION_GROUPS: Array<[string, string]> = [
    ['admin.login', 'Login admin'],
    ['admin.2fa', '2FA admin'],
    ['admin.export', 'Export data'],
    ['admin.rsvp', 'RSVP oleh admin'],
    ['admin.settings', 'Pengaturan'],
    ['admin.profile_blocked', 'Blokir profil'],
    ['admin.session_blocked', 'Blokir sesi'],
    ['guest.', 'Semua aktivitas tamu'],
    ['system.', 'Sistem'],
];

function actor(log: Log): string {
    if (log.actorType === 'admin') {
        return log.adminName ?? `Admin #${log.actorId}`;
    }

    return ACTOR_LABELS[log.actorType] ?? log.actorType;
}

export default function AuditLog({
    logs,
    filters,
    admins,
}: {
    logs: Paginated<Log>;
    filters: Filters;
    admins: Array<{ id: number; name: string }>;
}) {
    const apply = useQueryFilters(index().url, filters);
    const [selected, setSelected] = useState<Log | null>(null);
    const active = [
        'q',
        'action',
        'actor_type',
        'admin_id',
        'from',
        'to',
    ].filter((k) => filters[k as keyof Filters]).length;

    return (
        <>
            <Head title="Audit Log" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Audit Log"
                    description="Catatan aktivitas penting. Aplikasi hanya bisa menambah catatan, tidak mengubah atau menghapus. Pemilik akses database/VPS tetap mampu mengubah data secara teknis."
                    actions={
                        <ExportMenu
                            url={exportAuditLog().url}
                            query={filters}
                        />
                    }
                />

                <FilterToolbar
                    search={filters.q ?? ''}
                    onSearch={(q) => apply({ q }, { replace: true })}
                    placeholder="Cari aksi, ID target, IP, request ID"
                    activeCount={active}
                    onClear={() =>
                        apply({
                            q: undefined,
                            action: undefined,
                            actor_type: undefined,
                            admin_id: undefined,
                            from: undefined,
                            to: undefined,
                        })
                    }
                >
                    <NativeSelect
                        aria-label="Jenis aktivitas"
                        value={filters.action ?? ''}
                        onChange={(e) => apply({ action: e.target.value })}
                    >
                        <option value="">Semua aktivitas</option>
                        {ACTION_GROUPS.map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Jenis aktor"
                        value={filters.actor_type ?? ''}
                        onChange={(e) => apply({ actor_type: e.target.value })}
                    >
                        <option value="">Semua aktor</option>
                        <option value="admin">Admin</option>
                        <option value="guest">Tamu</option>
                        <option value="system">Sistem</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Admin"
                        value={filters.admin_id ?? ''}
                        onChange={(e) => apply({ admin_id: e.target.value })}
                    >
                        <option value="">Semua admin</option>
                        {admins.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </NativeSelect>
                    <DateRange
                        label="Tanggal"
                        from={filters.from}
                        to={filters.to}
                        onChange={(c) => apply(c)}
                    />
                </FilterToolbar>

                <div className="rounded-lg border border-border bg-card">
                    {logs.data.length === 0 ? (
                        <EmptyState
                            icon={ScrollText}
                            title="Tidak ada catatan yang cocok"
                        />
                    ) : (
                        <Table className="min-w-[760px]">
                            <caption className="sr-only">
                                Audit log, terbaru di atas
                            </caption>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead scope="col">
                                        Waktu (WIB)
                                    </TableHead>
                                    <TableHead scope="col">Aktor</TableHead>
                                    <TableHead scope="col">Aktivitas</TableHead>
                                    <TableHead scope="col">Target</TableHead>
                                    <TableHead scope="col">IP</TableHead>
                                    <TableHead scope="col">
                                        <span className="sr-only">Detail</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {logs.data.map((log) => (
                                    <TableRow key={log.id}>
                                        <TableCell className="whitespace-nowrap tabular-nums">
                                            {formatDateTime(
                                                log.createdAt,
                                                true,
                                            )}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {actor(log)}
                                        </TableCell>
                                        <TableCell>
                                            {actionLabel(log.action)}
                                            <span className="block font-mono text-[11px] text-muted-foreground">
                                                {log.action}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {log.targetType
                                                ? `${log.targetType} ${(log.targetId ?? '').length > 12 ? `${log.targetId?.slice(0, 10)}…` : (log.targetId ?? '')}`
                                                : '—'}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs">
                                            {log.ipAddress ?? '—'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setSelected(log)}
                                                aria-label={`Detail aktivitas ${log.id}`}
                                            >
                                                <Eye />
                                                Detail
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </div>

                <DataPagination
                    page={logs}
                    label="catatan"
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />
            </div>

            <Dialog
                open={selected !== null}
                onOpenChange={(open) => !open && setSelected(null)}
            >
                <DialogContent className="sm:max-w-lg">
                    {selected && (
                        <>
                            <DialogTitle>
                                {actionLabel(selected.action)}
                            </DialogTitle>
                            <DialogDescription>
                                Catatan #{selected.id}. Metadata yang berisi
                                rahasia sudah disamarkan saat dicatat.
                            </DialogDescription>
                            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                                <dt className="text-muted-foreground">Waktu</dt>
                                <dd>
                                    {formatDateTime(selected.createdAt, true)}
                                </dd>
                                <dt className="text-muted-foreground">Aktor</dt>
                                <dd>{actor(selected)}</dd>
                                <dt className="text-muted-foreground">Aksi</dt>
                                <dd className="font-mono text-xs break-all">
                                    {selected.action}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Target
                                </dt>
                                <dd className="font-mono text-xs break-all">
                                    {selected.targetType
                                        ? `${selected.targetType} ${selected.targetId}`
                                        : '—'}
                                </dd>
                                <dt className="text-muted-foreground">IP</dt>
                                <dd className="font-mono text-xs">
                                    {selected.ipAddress ?? '—'}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Request ID
                                </dt>
                                <dd className="font-mono text-xs break-all">
                                    {selected.requestId ?? '—'}
                                </dd>
                            </dl>
                            <div>
                                <p className="mb-1 text-xs text-muted-foreground">
                                    Metadata
                                </p>
                                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">
                                    {selected.metadata
                                        ? JSON.stringify(
                                              selected.metadata,
                                              null,
                                              2,
                                          )
                                        : '—'}
                                </pre>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}

AuditLog.layout = {
    breadcrumbs: [{ title: 'Audit Log', href: index() }],
};
