import { Form, Head, Link } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    actionLabel,
    ACTOR_LABELS,
    formatDateTime,
    numberFormat,
} from '@/lib/format';
import { index as auditLog } from '@/routes/audit-log';

type LogEntry = {
    id: number;
    actor_type: string;
    actor_id: string | null;
    action: string;
    target_type: string | null;
    target_id: string | null;
    ip_address: string | null;
    created_at: string;
};

type Props = {
    logs: {
        data: LogEntry[];
        current_page: number;
        last_page: number;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    filters: { action: string };
};

export default function AuditLog({ logs, filters }: Props) {
    return (
        <>
            <Head title="Audit Log" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <div>
                    <h1 className="text-xl font-semibold">Audit Log</h1>
                    <p className="text-sm text-muted-foreground">
                        Catatan permanen aktivitas penting. Tidak dapat diubah
                        atau dihapus dari aplikasi.
                    </p>
                </div>

                <Form
                    {...auditLog.form()}
                    options={{ preserveState: true }}
                    className="flex flex-wrap items-end gap-2"
                >
                    <div className="grid gap-1.5">
                        <Label htmlFor="action">Filter aksi</Label>
                        <Input
                            id="action"
                            name="action"
                            defaultValue={filters.action}
                            placeholder="contoh: admin.login"
                            className="w-64"
                        />
                    </div>
                    <Button type="submit" variant="secondary">
                        <Search />
                        Terapkan
                    </Button>
                    {filters.action !== '' && (
                        <Button variant="ghost" asChild>
                            <Link href={auditLog()}>Hapus filter</Link>
                        </Button>
                    )}
                </Form>

                <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full min-w-[720px] text-left text-sm">
                        <caption className="sr-only">
                            Daftar audit log, terbaru di atas
                        </caption>
                        <thead className="bg-muted text-xs text-muted-foreground">
                            <tr>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Waktu
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Aktor
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Aksi
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    Target
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 font-medium"
                                >
                                    IP
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {logs.data.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="px-3 py-10 text-center text-muted-foreground"
                                    >
                                        Tidak ada catatan yang cocok.
                                    </td>
                                </tr>
                            ) : (
                                logs.data.map((log) => (
                                    <tr key={log.id}>
                                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                            <time dateTime={log.created_at}>
                                                {formatDateTime(log.created_at)}
                                            </time>
                                        </td>
                                        <td className="px-3 py-2">
                                            {ACTOR_LABELS[log.actor_type] ??
                                                log.actor_type}
                                            {log.actor_id && (
                                                <span className="text-muted-foreground">
                                                    {' '}
                                                    #{log.actor_id}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2">
                                            {actionLabel(log.action)}
                                            <span className="block font-mono text-xs text-muted-foreground">
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2 text-muted-foreground">
                                            {log.target_type
                                                ? `${log.target_type} #${log.target_id}`
                                                : '—'}
                                        </td>
                                        <td className="px-3 py-2 font-mono text-xs">
                                            {log.ip_address ?? '—'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <nav
                    className="flex items-center justify-between text-sm"
                    aria-label="Halaman audit log"
                >
                    <span className="text-muted-foreground">
                        {numberFormat.format(logs.total)} catatan · halaman{' '}
                        {logs.current_page} dari {Math.max(1, logs.last_page)}
                    </span>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            asChild={logs.prev_page_url !== null}
                            disabled={logs.prev_page_url === null}
                        >
                            {logs.prev_page_url ? (
                                <Link href={logs.prev_page_url} preserveScroll>
                                    Sebelumnya
                                </Link>
                            ) : (
                                <span>Sebelumnya</span>
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            asChild={logs.next_page_url !== null}
                            disabled={logs.next_page_url === null}
                        >
                            {logs.next_page_url ? (
                                <Link href={logs.next_page_url} preserveScroll>
                                    Berikutnya
                                </Link>
                            ) : (
                                <span>Berikutnya</span>
                            )}
                        </Button>
                    </div>
                </nav>
            </div>
        </>
    );
}

AuditLog.layout = {
    breadcrumbs: [{ title: 'Audit Log', href: auditLog() }],
};
