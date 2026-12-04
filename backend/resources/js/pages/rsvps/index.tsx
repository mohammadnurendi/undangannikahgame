import { Head, Link } from '@inertiajs/react';
import { ClipboardList, Lock, Pencil } from 'lucide-react';
import { DataPagination } from '@/components/data-pagination';
import { DateRange } from '@/components/date-range';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { FilterToolbar } from '@/components/filter-toolbar';
import { GuestAvatar } from '@/components/guest-avatar';
import { PageHeader } from '@/components/page-header';
import { RsvpEditDialog } from '@/components/rsvp-edit-dialog';
import { BlockedBadge, DemoBadge, RsvpBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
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
import type { Paginated, RsvpStatus } from '@/lib/labels';
import { rsvps as exportRsvps } from '@/routes/exports';
import { show as guestShow } from '@/routes/guests';
import { index } from '@/routes/rsvps';

type Row = {
    id: number;
    profileId: string;
    displayName: string;
    avatar: string;
    respondentName: string;
    status: RsvpStatus;
    partySize: number;
    lastUpdatedBy: 'guest' | 'admin';
    blocked: boolean;
    isDemo: boolean;
    updatedAt: string;
};
type Summary = {
    responses: number;
    attending: number;
    notAttending: number;
    undecided: number;
    expectedPeople: number;
    undecidedPeople: number;
};
type Filters = {
    q?: string;
    status?: string;
    source?: string;
    from?: string;
    to?: string;
    sort?: string;
    per_page?: string;
};

export default function RsvpsIndex({
    rsvps,
    filters,
    summary,
    maxPartySize,
    rsvpEnabled,
}: {
    rsvps: Paginated<Row>;
    filters: Filters;
    summary: Summary;
    maxPartySize: number;
    rsvpEnabled: boolean;
}) {
    const apply = useQueryFilters(index().url, filters);
    const active = ['q', 'status', 'source', 'from', 'to'].filter(
        (k) => filters[k as keyof Filters],
    ).length;
    const strip = [
        { label: 'Jawaban', value: summary.responses },
        { label: 'Hadir', value: summary.attending },
        { label: 'Tidak hadir', value: summary.notAttending },
        { label: 'Belum memastikan', value: summary.undecided },
        {
            label: 'Perkiraan orang hadir',
            value: summary.expectedPeople,
            strong: true,
        },
        { label: 'Orang belum memastikan', value: summary.undecidedPeople },
    ];

    return (
        <>
            <Head title="RSVP" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="RSVP"
                    description={`Satu RSVP aktif per profil. Jumlah orang termasuk pengisi, maksimal ${maxPartySize}. Perkiraan hadir hanya menjumlahkan status Hadir.`}
                    actions={
                        <ExportMenu url={exportRsvps().url} query={filters} />
                    }
                />

                {!rsvpEnabled && (
                    <p className="flex items-center gap-2 rounded-md border border-amber-600/30 bg-amber-500/5 px-3 py-2 text-xs">
                        <Lock
                            className="size-4 shrink-0 text-amber-700 dark:text-amber-300"
                            aria-hidden="true"
                        />
                        Penerimaan RSVP dari tamu sedang ditutup. Admin tetap
                        bisa mencatat RSVP.
                    </p>
                )}

                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3 xl:grid-cols-6">
                    {strip.map((s) => (
                        <div key={s.label} className="bg-card px-4 py-3">
                            <dt className="text-xs text-muted-foreground">
                                {s.label}
                            </dt>
                            <dd
                                className={`mt-0.5 text-xl tracking-tight tabular-nums ${s.strong ? 'font-semibold text-primary' : 'font-semibold'}`}
                            >
                                {numberFormat.format(s.value)}
                            </dd>
                        </div>
                    ))}
                </dl>

                <FilterToolbar
                    search={filters.q ?? ''}
                    onSearch={(q) => apply({ q }, { replace: true })}
                    placeholder="Cari nama atau Guest ID"
                    activeCount={active}
                    onClear={() =>
                        apply({
                            q: undefined,
                            status: undefined,
                            source: undefined,
                            from: undefined,
                            to: undefined,
                        })
                    }
                >
                    <NativeSelect
                        aria-label="Status kehadiran"
                        value={filters.status ?? ''}
                        onChange={(e) => apply({ status: e.target.value })}
                    >
                        <option value="">Semua status</option>
                        <option value="attending">Hadir</option>
                        <option value="not_attending">Tidak hadir</option>
                        <option value="undecided">Belum memastikan</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Sumber data"
                        value={filters.source ?? ''}
                        onChange={(e) => apply({ source: e.target.value })}
                    >
                        <option value="">Semua data</option>
                        <option value="real">Data nyata</option>
                        <option value="demo">Data demo</option>
                    </NativeSelect>
                    <DateRange
                        label="Diperbarui"
                        from={filters.from}
                        to={filters.to}
                        onChange={(c) => apply(c)}
                    />
                    <NativeSelect
                        aria-label="Urutkan"
                        value={filters.sort ?? 'updated_desc'}
                        onChange={(e) => apply({ sort: e.target.value })}
                    >
                        <option value="updated_desc">Terbaru diperbarui</option>
                        <option value="updated_asc">Terlama diperbarui</option>
                        <option value="name">Nama A–Z</option>
                        <option value="party_desc">Rombongan terbesar</option>
                    </NativeSelect>
                </FilterToolbar>

                <div className="rounded-lg border border-border bg-card">
                    {rsvps.data.length === 0 ? (
                        <EmptyState
                            icon={ClipboardList}
                            title={
                                active
                                    ? 'Tidak ada RSVP yang cocok dengan filter'
                                    : 'Belum ada RSVP'
                            }
                        >
                            {active
                                ? 'Ubah atau hapus filter.'
                                : 'RSVP muncul setelah tamu mengisi Buku Tamu di game, atau dicatat admin dari Detail Tamu.'}
                        </EmptyState>
                    ) : (
                        <>
                            <div className="hidden lg:block">
                                <Table>
                                    <caption className="sr-only">
                                        Daftar RSVP
                                    </caption>
                                    <TableHeader>
                                        <TableRow className="hover:bg-transparent">
                                            <TableHead scope="col">
                                                Tamu
                                            </TableHead>
                                            <TableHead scope="col">
                                                Status
                                            </TableHead>
                                            <TableHead
                                                scope="col"
                                                className="text-right"
                                            >
                                                Orang
                                            </TableHead>
                                            <TableHead scope="col">
                                                Diperbarui
                                            </TableHead>
                                            <TableHead scope="col">
                                                <span className="sr-only">
                                                    Aksi
                                                </span>
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {rsvps.data.map((r) => (
                                            <TableRow key={r.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-2.5">
                                                        <GuestAvatar
                                                            name={r.displayName}
                                                            avatar={r.avatar}
                                                        />
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={guestShow(
                                                                    r.profileId,
                                                                )}
                                                                className="block max-w-[20rem] truncate font-medium underline-offset-4 hover:underline"
                                                            >
                                                                {r.displayName}
                                                            </Link>
                                                            <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                                                {r.respondentName !==
                                                                    r.displayName && (
                                                                    <span>
                                                                        RSVP
                                                                        a.n.{' '}
                                                                        {
                                                                            r.respondentName
                                                                        }
                                                                    </span>
                                                                )}
                                                                {r.blocked && (
                                                                    <BlockedBadge />
                                                                )}
                                                                {r.isDemo && (
                                                                    <DemoBadge />
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <RsvpBadge
                                                        status={r.status}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {r.partySize}
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {formatDateTime(
                                                        r.updatedAt,
                                                    )}
                                                    <span className="block text-xs">
                                                        oleh{' '}
                                                        {r.lastUpdatedBy ===
                                                        'admin'
                                                            ? 'admin'
                                                            : 'tamu'}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <RsvpEditDialog
                                                        profileId={r.profileId}
                                                        maxPartySize={
                                                            maxPartySize
                                                        }
                                                        defaults={{
                                                            name: r.respondentName,
                                                            status: r.status,
                                                            partySize:
                                                                r.partySize,
                                                        }}
                                                        trigger={
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                aria-label={`Ubah RSVP ${r.displayName}`}
                                                            >
                                                                <Pencil />
                                                                Ubah
                                                            </Button>
                                                        }
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                            <ul
                                className="divide-y divide-border lg:hidden"
                                aria-label="Daftar RSVP"
                            >
                                {rsvps.data.map((r) => (
                                    <li
                                        key={r.id}
                                        className="flex items-start gap-3 px-3 py-3"
                                    >
                                        <GuestAvatar
                                            name={r.displayName}
                                            avatar={r.avatar}
                                        />
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <Link
                                                href={guestShow(r.profileId)}
                                                className="block truncate font-medium"
                                            >
                                                {r.displayName}
                                            </Link>
                                            <div className="flex flex-wrap items-center gap-1">
                                                <RsvpBadge status={r.status} />
                                                <span className="text-xs text-muted-foreground">
                                                    {r.partySize} orang
                                                </span>
                                                {r.blocked && <BlockedBadge />}
                                                {r.isDemo && <DemoBadge />}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                Diperbarui{' '}
                                                {formatDateTime(r.updatedAt)}
                                            </p>
                                        </div>
                                        <RsvpEditDialog
                                            profileId={r.profileId}
                                            maxPartySize={maxPartySize}
                                            defaults={{
                                                name: r.respondentName,
                                                status: r.status,
                                                partySize: r.partySize,
                                            }}
                                            trigger={
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Ubah RSVP ${r.displayName}`}
                                                >
                                                    <Pencil />
                                                </Button>
                                            }
                                        />
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>

                <DataPagination
                    page={rsvps}
                    label="RSVP"
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />
            </div>
        </>
    );
}

RsvpsIndex.layout = {
    breadcrumbs: [{ title: 'RSVP', href: index() }],
};
