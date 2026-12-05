import { Head, Link } from '@inertiajs/react';
import { Gift as GiftIcon, Info, Plus } from 'lucide-react';
import { DataPagination } from '@/components/data-pagination';
import { DateRange } from '@/components/date-range';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { FilterToolbar } from '@/components/filter-toolbar';
import { Field, FormDialog, textareaClass } from '@/components/form-dialog';
import type { GiftSource, GiftStatus } from '@/components/gift-badges';
import {
    AnonymousBadge,
    formatRupiah,
    GIFT_SOURCE_LABELS,
    GIFT_STATUS_LABELS,
    GiftStatusBadge,
    ReviewBadge,
    TestMoneyBadge,
} from '@/components/gift-badges';
import { PageHeader } from '@/components/page-header';
import { DemoBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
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
import { formatDateTime, numberFormat } from '@/lib/format';
import type { Paginated } from '@/lib/labels';
import { gifts as exportGifts } from '@/routes/exports';
import { cash, index, show } from '@/routes/gifts';

export type GiftRow = {
    id: string;
    source: GiftSource;
    status: GiftStatus;
    amount: number;
    fee: number | null;
    testMoney: boolean;
    anonymous: boolean;
    displayName: string | null;
    senderName: string | null;
    profileId: string | null;
    isDemo: boolean;
    reference: string | null;
    orderId: string | null;
    hasProof: boolean;
    needsReview: boolean;
    createdAt: string;
    paidAt: string | null;
};
type Summary = {
    real: {
        verifiedGross: number;
        verifiedCount: number;
        bySource: Record<GiftSource, number>;
        feeKnown: number;
        feeUnknownCount: number;
        pendingCount: number;
        pendingAmount: number;
    };
    test: { paidGross: number; paidCount: number; pendingCount: number };
    needsReview: number;
};
type Filters = Partial<
    Record<
        | 'q'
        | 'status'
        | 'source'
        | 'money'
        | 'review'
        | 'anonymous'
        | 'from'
        | 'to'
        | 'sort'
        | 'per_page',
        string
    >
>;

function Who({ g }: { g: GiftRow }) {
    return (
        <div className="min-w-0">
            <Link
                href={show(g.id)}
                className="block max-w-[16rem] truncate font-medium underline-offset-4 hover:underline"
            >
                {g.anonymous ? 'Anonim' : (g.displayName ?? 'Tanpa nama')}
            </Link>
            <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <span>{GIFT_SOURCE_LABELS[g.source]}</span>
                {g.anonymous && <AnonymousBadge />}
                {g.testMoney && <TestMoneyBadge />}
                {g.needsReview && <ReviewBadge />}
                {g.isDemo && <DemoBadge />}
            </div>
        </div>
    );
}

export function CashDialog({ maxManual }: { maxManual: number }) {
    return (
        <FormDialog
            trigger={
                <Button>
                    <Plus />
                    Catat amplop tunai
                </Button>
            }
            title="Catat amplop tunai"
            description="Untuk amplop yang diterima langsung. Langsung dihitung sebagai hadiah diterima; kesalahan diperbaiki lewat koreksi, bukan dihapus."
            action={cash.form()}
            submitLabel="Simpan"
        >
            {(errors) => (
                <>
                    <Field
                        id="cash-amount"
                        name="amount"
                        label="Nominal (Rp)"
                        type="number"
                        inputMode="numeric"
                        min={1000}
                        max={maxManual}
                        step={1}
                        required
                        error={errors.amount}
                    />
                    <Field
                        id="cash-sender"
                        name="senderName"
                        label="Nama pemberi (opsional)"
                        maxLength={80}
                        error={errors.senderName}
                    />
                    <Field
                        id="cash-received"
                        name="receivedAt"
                        label="Diterima pada (WIB, opsional)"
                        type="datetime-local"
                        error={errors.receivedAt}
                    />
                    <div className="flex items-center gap-2">
                        <input type="hidden" name="anonymous" value="0" />
                        <Checkbox id="cash-anon" name="anonymous" value="1" />
                        <Label htmlFor="cash-anon">
                            Anonim (nama tidak tampil di daftar dan export)
                        </Label>
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="cash-note">Catatan (opsional)</Label>
                        <textarea
                            id="cash-note"
                            name="note"
                            maxLength={500}
                            className={textareaClass}
                        />
                    </div>
                </>
            )}
        </FormDialog>
    );
}

export default function GiftsIndex({
    gifts,
    filters,
    summary,
    methods,
    maxManual,
}: {
    gifts: Paginated<GiftRow>;
    filters: Filters;
    summary: Summary;
    methods: {
        enabled: boolean;
        gateway: boolean;
        manual: boolean;
        gatewayEnvironment: 'mock' | 'sandbox' | null;
    };
    maxManual: number;
}) {
    const apply = useQueryFilters(index().url, filters);
    const keys = [
        'q',
        'status',
        'source',
        'money',
        'review',
        'anonymous',
        'from',
        'to',
    ] as const;
    const active = keys.filter((k) => filters[k]).length;
    const strip = [
        {
            label: 'Hadiah diterima (uang nyata)',
            value: formatRupiah(summary.real.verifiedGross),
            note: `${numberFormat.format(summary.real.verifiedCount)} hadiah`,
            strong: true,
        },
        {
            label: 'Transfer menunggu dicocokkan',
            value: formatRupiah(summary.real.pendingAmount),
            note: `${numberFormat.format(summary.real.pendingCount)} konfirmasi`,
        },
        {
            label: 'Perlu ditinjau',
            value: numberFormat.format(summary.needsReview),
            note: 'Konfirmasi baru atau data provider tidak cocok',
        },
        {
            label: 'Biaya & bersih',
            value:
                summary.real.feeUnknownCount > 0 ||
                summary.real.bySource.gateway === 0
                    ? 'Tidak diketahui'
                    : formatRupiah(summary.real.feeKnown),
            note: 'Tunai & transfer tanpa biaya yang tercatat',
        },
        {
            label: 'Uang uji (bukan sungguhan)',
            value: formatRupiah(summary.test.paidGross),
            note: `${numberFormat.format(summary.test.paidCount)} berhasil · ${numberFormat.format(summary.test.pendingCount)} menunggu`,
        },
    ];

    return (
        <>
            <Head title="Wedding Gift" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Wedding Gift"
                    description="Hadiah opsional dari tamu: QRIS online, transfer bank (dicocokkan manual dengan mutasi) dan amplop tunai. Uang uji selalu dipisah dari uang nyata."
                    actions={
                        <div className="flex flex-wrap gap-2">
                            <ExportMenu
                                url={exportGifts().url}
                                query={filters}
                            />
                            <CashDialog maxManual={maxManual} />
                        </div>
                    }
                />

                <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
                    <Info
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                    />
                    <span>
                        {methods.enabled
                            ? 'Pos Amplop terbuka. '
                            : 'Penerimaan hadiah ditutup di Pengaturan. '}
                        QRIS online:{' '}
                        {methods.gateway
                            ? `aktif (${methods.gatewayEnvironment === 'mock' ? 'simulasi lokal' : 'Midtrans sandbox'}, uang uji)`
                            : 'tidak tampil'}
                        . Transfer bank:{' '}
                        {methods.manual
                            ? 'aktif'
                            : 'tidak tampil (rekening belum disetujui atau ditutup)'}
                        . Pembayaran production belum diaktifkan.
                    </span>
                </p>

                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-5">
                    {strip.map((s) => (
                        <div key={s.label} className="bg-card px-4 py-3">
                            <dt className="text-xs text-muted-foreground">
                                {s.label}
                            </dt>
                            <dd
                                className={`mt-0.5 text-lg font-semibold tracking-tight tabular-nums ${s.strong ? 'text-primary' : ''}`}
                            >
                                {s.value}
                            </dd>
                            <dd className="text-xs text-muted-foreground">
                                {s.note}
                            </dd>
                        </div>
                    ))}
                </dl>

                <FilterToolbar
                    search={filters.q ?? ''}
                    onSearch={(q) => apply({ q }, { replace: true })}
                    placeholder="Cari nama, referensi atau Order ID"
                    activeCount={active}
                    onClear={() =>
                        apply(
                            Object.fromEntries(keys.map((k) => [k, undefined])),
                        )
                    }
                >
                    <NativeSelect
                        aria-label="Status"
                        value={filters.status ?? ''}
                        onChange={(e) => apply({ status: e.target.value })}
                    >
                        <option value="">Semua status</option>
                        {(Object.keys(GIFT_STATUS_LABELS) as GiftStatus[]).map(
                            (s) => (
                                <option key={s} value={s}>
                                    {GIFT_STATUS_LABELS[s]}
                                </option>
                            ),
                        )}
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Metode"
                        value={filters.source ?? ''}
                        onChange={(e) => apply({ source: e.target.value })}
                    >
                        <option value="">Semua metode</option>
                        {(Object.keys(GIFT_SOURCE_LABELS) as GiftSource[]).map(
                            (s) => (
                                <option key={s} value={s}>
                                    {GIFT_SOURCE_LABELS[s]}
                                </option>
                            ),
                        )}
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
                    <NativeSelect
                        aria-label="Tinjauan"
                        value={filters.review ?? ''}
                        onChange={(e) => apply({ review: e.target.value })}
                    >
                        <option value="">Semua</option>
                        <option value="1">Perlu ditinjau</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Anonim"
                        value={filters.anonymous ?? ''}
                        onChange={(e) => apply({ anonymous: e.target.value })}
                    >
                        <option value="">Anonim & bernama</option>
                        <option value="yes">Anonim</option>
                        <option value="no">Bernama</option>
                    </NativeSelect>
                    <DateRange
                        label="Dibuat"
                        from={filters.from}
                        to={filters.to}
                        onChange={(c) => apply(c)}
                    />
                    <NativeSelect
                        aria-label="Urutkan"
                        value={filters.sort ?? 'newest'}
                        onChange={(e) => apply({ sort: e.target.value })}
                    >
                        <option value="newest">Terbaru</option>
                        <option value="oldest">Terlama</option>
                        <option value="amount">Nominal terbesar</option>
                    </NativeSelect>
                </FilterToolbar>

                <div className="rounded-lg border border-border bg-card">
                    {gifts.data.length === 0 ? (
                        <EmptyState
                            icon={GiftIcon}
                            title={
                                active
                                    ? 'Tidak ada hadiah yang cocok dengan filter'
                                    : 'Belum ada hadiah'
                            }
                        >
                            {active
                                ? 'Ubah atau hapus filter.'
                                : 'Hadiah muncul setelah tamu memakai pos Amplop di game, atau saat admin mencatat amplop tunai.'}
                        </EmptyState>
                    ) : (
                        <>
                            <div className="hidden lg:block">
                                <Table>
                                    <caption className="sr-only">
                                        Daftar hadiah
                                    </caption>
                                    <TableHeader>
                                        <TableRow className="hover:bg-transparent">
                                            <TableHead scope="col">
                                                Dari
                                            </TableHead>
                                            <TableHead scope="col">
                                                Status
                                            </TableHead>
                                            <TableHead
                                                scope="col"
                                                className="text-right"
                                            >
                                                Nominal
                                            </TableHead>
                                            <TableHead scope="col">
                                                Referensi
                                            </TableHead>
                                            <TableHead scope="col">
                                                Dibuat
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {gifts.data.map((g) => (
                                            <TableRow key={g.id}>
                                                <TableCell>
                                                    <Who g={g} />
                                                </TableCell>
                                                <TableCell>
                                                    <GiftStatusBadge
                                                        status={g.status}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right font-medium tabular-nums">
                                                    {formatRupiah(g.amount)}
                                                </TableCell>
                                                <TableCell className="max-w-[12rem] truncate text-xs text-muted-foreground">
                                                    {g.reference ??
                                                        g.orderId ??
                                                        '—'}
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {formatDateTime(
                                                        g.createdAt,
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                            <ul
                                className="divide-y divide-border lg:hidden"
                                aria-label="Daftar hadiah"
                            >
                                {gifts.data.map((g) => (
                                    <li
                                        key={g.id}
                                        className="flex items-start justify-between gap-3 px-3 py-3"
                                    >
                                        <Who g={g} />
                                        <div className="shrink-0 space-y-1 text-right">
                                            <div className="font-medium tabular-nums">
                                                {formatRupiah(g.amount)}
                                            </div>
                                            <GiftStatusBadge
                                                status={g.status}
                                            />
                                            <div className="text-xs text-muted-foreground">
                                                {formatDateTime(g.createdAt)}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>

                <DataPagination
                    page={gifts}
                    label="hadiah"
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />
            </div>
        </>
    );
}

GiftsIndex.layout = {
    breadcrumbs: [{ title: 'Wedding Gift', href: index() }],
};
