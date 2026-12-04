import { Head, Link } from '@inertiajs/react';
import {
    ClipboardList,
    FileSpreadsheet,
    ScrollText,
    Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { PageHeader } from '@/components/page-header';
import { formatDateTime, numberFormat } from '@/lib/format';
import { index as auditIndex } from '@/routes/audit-log';
import { attendanceSummary, auditLog, guests, rsvps } from '@/routes/exports';
import { index as guestsIndex } from '@/routes/guests';
import { index } from '@/routes/reports';
import { index as rsvpsIndex } from '@/routes/rsvps';

type Props = {
    counts: { guests: number; rsvps: number; auditLogs: number };
    recentExports: Array<{
        id: number;
        type: string;
        admin: string | null;
        createdAt: string;
    }>;
};

const TYPE_LABELS: Record<string, string> = {
    guests: 'Data tamu',
    rsvps: 'RSVP',
    attendance_summary: 'Ringkasan kehadiran',
    audit_log: 'Audit log',
};

function ExportRow({
    icon: Icon,
    title,
    description,
    url,
    filterHref,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
    url: string;
    filterHref?: { href: string; label: string };
}) {
    return (
        <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                    <Icon
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                    />
                </span>
                <div className="min-w-0">
                    <p className="text-sm font-medium">{title}</p>
                    <p className="text-sm text-muted-foreground">
                        {description}
                    </p>
                    {filterHref && (
                        <Link
                            href={filterHref.href}
                            className="text-xs text-primary underline-offset-4 hover:underline"
                        >
                            {filterHref.label}
                        </Link>
                    )}
                </div>
            </div>
            <ExportMenu url={url} label="Unduh" />
        </li>
    );
}

export default function Reports({ counts, recentExports }: Props) {
    return (
        <>
            <Head title="Laporan & Export" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Laporan & Export"
                    description="CSV UTF-8 yang terbuka benar di Excel. Isi yang diawali =, +, -, @ diberi tanda kutip agar tidak dijalankan sebagai rumus. Setiap unduhan meminta konfirmasi kata sandi dan dicatat di audit log."
                />
                <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                    <ExportRow
                        icon={Users}
                        title="Daftar tamu"
                        description={`${numberFormat.format(counts.guests)} profil. Untuk export dengan filter, gunakan tombol Export di halaman Data Tamu.`}
                        url={guests().url}
                        filterHref={{
                            href: guestsIndex().url,
                            label: 'Buka Data Tamu dengan filter →',
                        }}
                    />
                    <ExportRow
                        icon={ClipboardList}
                        title="RSVP"
                        description={`${numberFormat.format(counts.rsvps)} jawaban dengan status dan jumlah orang.`}
                        url={rsvps().url}
                        filterHref={{
                            href: rsvpsIndex().url,
                            label: 'Buka RSVP dengan filter →',
                        }}
                    />
                    <ExportRow
                        icon={FileSpreadsheet}
                        title="Ringkasan kehadiran"
                        description="Jumlah per status, perkiraan orang hadir, dan target. Tanpa data pribadi."
                        url={attendanceSummary().url}
                    />
                    <ExportRow
                        icon={ScrollText}
                        title="Audit log"
                        description={`${numberFormat.format(counts.auditLogs)} catatan, metadata sudah disamarkan.`}
                        url={auditLog().url}
                        filterHref={{
                            href: auditIndex().url,
                            label: 'Buka Audit Log dengan filter →',
                        }}
                    />
                </ul>

                <section className="rounded-lg border border-border bg-card">
                    <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
                        Unduhan terakhir
                    </h2>
                    {recentExports.length === 0 ? (
                        <EmptyState
                            icon={FileSpreadsheet}
                            title="Belum ada unduhan"
                        />
                    ) : (
                        <ul className="divide-y divide-border">
                            {recentExports.map((e) => (
                                <li
                                    key={e.id}
                                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                                >
                                    <span>
                                        {TYPE_LABELS[e.type] ?? e.type}
                                        <span className="text-muted-foreground">
                                            {' '}
                                            · {e.admin ?? 'admin'}
                                        </span>
                                    </span>
                                    <time
                                        dateTime={e.createdAt}
                                        className="text-xs text-muted-foreground tabular-nums"
                                    >
                                        {formatDateTime(e.createdAt)}
                                    </time>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}

Reports.layout = {
    breadcrumbs: [{ title: 'Laporan & Export', href: index() }],
};
