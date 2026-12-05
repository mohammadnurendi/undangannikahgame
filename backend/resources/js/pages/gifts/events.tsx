import { Head, Link } from '@inertiajs/react';
import { ReceiptText } from 'lucide-react';
import { DataPagination } from '@/components/data-pagination';
import { EmptyState } from '@/components/empty-state';
import type { GiftSource, GiftStatus } from '@/components/gift-badges';
import {
    formatRupiah,
    GIFT_SOURCE_LABELS,
    GIFT_STATUS_LABELS,
    TestMoneyBadge,
} from '@/components/gift-badges';
import { PageHeader } from '@/components/page-header';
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
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/lib/labels';
import { ACTOR, EVENT_LABELS } from '@/pages/gifts/show';
import { index } from '@/routes/gift-events';
import { show } from '@/routes/gifts';

type Row = {
    id: number;
    giftId: string;
    type: string;
    from: GiftStatus | null;
    to: GiftStatus | null;
    actorType: keyof typeof ACTOR;
    actor: string | null;
    reason: string | null;
    amount: number;
    source: GiftSource;
    testMoney: boolean;
    createdAt: string;
};
type Filters = Partial<Record<'type' | 'actor' | 'money' | 'per_page', string>>;

export default function GiftEvents({
    events,
    filters,
}: {
    events: Paginated<Row>;
    filters: Filters;
}) {
    const apply = useQueryFilters(index().url, filters);

    return (
        <>
            <Head title="Riwayat Transaksi" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Riwayat Transaksi"
                    description="Semua kejadian hadiah dari tamu, penyedia pembayaran dan admin, append-only. Nama tidak ditampilkan di sini; buka detail hadiah bila perlu."
                />
                <div className="flex flex-wrap gap-2">
                    <NativeSelect
                        aria-label="Jenis kejadian"
                        value={filters.type ?? ''}
                        onChange={(e) => apply({ type: e.target.value })}
                    >
                        <option value="">Semua kejadian</option>
                        {Object.entries(EVENT_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                                {label}
                            </option>
                        ))}
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Pelaku"
                        value={filters.actor ?? ''}
                        onChange={(e) => apply({ actor: e.target.value })}
                    >
                        <option value="">Semua pelaku</option>
                        {Object.entries(ACTOR).map(([k, label]) => (
                            <option key={k} value={k}>
                                {label}
                            </option>
                        ))}
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Jenis uang"
                        value={filters.money ?? ''}
                        onChange={(e) => apply({ money: e.target.value })}
                    >
                        <option value="">Uang nyata & uji</option>
                        <option value="real">Uang nyata</option>
                        <option value="test">Uang uji</option>
                    </NativeSelect>
                </div>

                <div className="rounded-lg border border-border bg-card">
                    {events.data.length === 0 ? (
                        <EmptyState
                            icon={ReceiptText}
                            title="Belum ada kejadian"
                        >
                            Kejadian muncul saat tamu membuat hadiah, penyedia
                            mengirim status, atau admin meninjau.
                        </EmptyState>
                    ) : (
                        <Table>
                            <caption className="sr-only">
                                Riwayat transaksi hadiah
                            </caption>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead scope="col">Waktu</TableHead>
                                    <TableHead scope="col">Kejadian</TableHead>
                                    <TableHead scope="col">Hadiah</TableHead>
                                    <TableHead scope="col">Oleh</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {events.data.map((e) => (
                                    <TableRow key={e.id}>
                                        <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                                            {formatDateTime(e.createdAt)}
                                        </TableCell>
                                        <TableCell>
                                            <span className="font-medium">
                                                {EVENT_LABELS[e.type] ?? e.type}
                                            </span>
                                            {e.from &&
                                                e.to &&
                                                e.from !== e.to && (
                                                    <span className="block text-xs text-muted-foreground">
                                                        {
                                                            GIFT_STATUS_LABELS[
                                                                e.from
                                                            ]
                                                        }{' '}
                                                        →{' '}
                                                        {
                                                            GIFT_STATUS_LABELS[
                                                                e.to
                                                            ]
                                                        }
                                                    </span>
                                                )}
                                            {e.reason && (
                                                <span className="block max-w-[24rem] truncate text-xs text-muted-foreground">
                                                    {e.reason}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Link
                                                href={show(e.giftId)}
                                                className="font-medium tabular-nums underline-offset-4 hover:underline"
                                            >
                                                {formatRupiah(e.amount)}
                                            </Link>
                                            <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                                {GIFT_SOURCE_LABELS[e.source]}
                                                {e.testMoney && (
                                                    <TestMoneyBadge />
                                                )}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-sm">
                                            {e.actor ?? ACTOR[e.actorType]}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </div>
                <DataPagination
                    page={events}
                    label="kejadian"
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />
            </div>
        </>
    );
}

GiftEvents.layout = {
    breadcrumbs: [{ title: 'Riwayat Transaksi', href: index() }],
};
