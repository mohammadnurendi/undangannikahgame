import { Head, Link } from '@inertiajs/react';
import { UserRoundSearch } from 'lucide-react';
import { DataPagination } from '@/components/data-pagination';
import { DateRange } from '@/components/date-range';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { FilterToolbar } from '@/components/filter-toolbar';
import { GuestAvatar } from '@/components/guest-avatar';
import { PageHeader } from '@/components/page-header';
import {
    BlockedBadge,
    DemoBadge,
    DuplicateBadge,
    RsvpBadge,
} from '@/components/status-badge';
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
import { formatDateTime, STATIONS } from '@/lib/format';
import type { Paginated, RsvpStatus } from '@/lib/labels';
import { guests as exportGuests } from '@/routes/exports';
import { index, show } from '@/routes/guests';

type Guest = {
    id: string;
    displayName: string;
    avatar: string;
    createdAt: string;
    lastSeenAt: string | null;
    profileBlocked: boolean;
    sessionBlocked: boolean;
    isDemo: boolean;
    possibleDuplicate: boolean;
    rsvpStatus: RsvpStatus | null;
    rsvpPartySize: number | null;
    stationsVisited: number;
    gameStartedAt: string | null;
    gameCompletedAt: string | null;
};

type Filters = {
    q?: string;
    status?: string;
    rsvp?: string;
    source?: string;
    progress?: string;
    duplicates?: string;
    from?: string;
    to?: string;
    sort?: string;
    per_page?: string;
};

/** Current run in "n/6"; "Selesai" once the guest has ever reached the Pelaminan. */
function Journey({ g }: { g: Guest }) {
    if (g.gameCompletedAt) {
        return (
            <span className="inline-flex items-center rounded-md bg-emerald-600/10 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Selesai
            </span>
        );
    }

    return (
        <span className="text-xs text-muted-foreground tabular-nums">
            {g.gameStartedAt
                ? `${g.stationsVisited}/${STATIONS.length} pos`
                : 'Belum mulai'}
        </span>
    );
}

function Badges({ g }: { g: Guest }) {
    return (
        <>
            {(g.profileBlocked || g.sessionBlocked) && (
                <BlockedBadge
                    label={g.profileBlocked ? 'Diblokir' : 'Sesi diblokir'}
                />
            )}
            {g.possibleDuplicate && <DuplicateBadge />}
            {g.isDemo && <DemoBadge />}
        </>
    );
}

export default function GuestsIndex({
    guests,
    filters,
}: {
    guests: Paginated<Guest>;
    filters: Filters;
}) {
    const apply = useQueryFilters(index().url, filters);
    const active = [
        'q',
        'status',
        'rsvp',
        'source',
        'progress',
        'duplicates',
        'from',
        'to',
    ].filter((k) => filters[k as keyof Filters]).length;

    return (
        <>
            <Head title="Data Tamu" />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title="Data Tamu"
                    description="Profil yang dibuat tamu sendiri di game. Nama tidak diverifikasi; tanda “Nama sama” hanya petunjuk, profil tidak pernah digabung otomatis."
                    actions={
                        <ExportMenu url={exportGuests().url} query={filters} />
                    }
                />

                <FilterToolbar
                    search={filters.q ?? ''}
                    onSearch={(q) => apply({ q }, { replace: true })}
                    placeholder="Cari nama atau Guest ID"
                    activeCount={active}
                    onClear={() =>
                        apply({
                            q: undefined,
                            status: undefined,
                            rsvp: undefined,
                            source: undefined,
                            progress: undefined,
                            duplicates: undefined,
                            from: undefined,
                            to: undefined,
                        })
                    }
                >
                    <NativeSelect
                        aria-label="Status profil"
                        value={filters.status ?? ''}
                        onChange={(e) => apply({ status: e.target.value })}
                    >
                        <option value="">Semua status</option>
                        <option value="active">Aktif</option>
                        <option value="blocked">Diblokir</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Status RSVP"
                        value={filters.rsvp ?? ''}
                        onChange={(e) => apply({ rsvp: e.target.value })}
                    >
                        <option value="">Semua RSVP</option>
                        <option value="none">Belum RSVP</option>
                        <option value="attending">Hadir</option>
                        <option value="not_attending">Tidak hadir</option>
                        <option value="undecided">Belum memastikan</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Perjalanan game"
                        value={filters.progress ?? ''}
                        onChange={(e) => apply({ progress: e.target.value })}
                    >
                        <option value="">Semua perjalanan</option>
                        <option value="not_started">Belum mulai</option>
                        <option value="playing">Sedang berjalan</option>
                        <option value="completed">Sampai Pelaminan</option>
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
                    <label className="flex h-9 items-center gap-2 rounded-md border border-input px-2.5 text-sm">
                        <input
                            type="checkbox"
                            checked={filters.duplicates === '1'}
                            onChange={(e) =>
                                apply({
                                    duplicates: e.target.checked
                                        ? '1'
                                        : undefined,
                                })
                            }
                            className="size-4 accent-[var(--primary)]"
                        />
                        Nama sama
                    </label>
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
                        <option value="name">Nama A–Z</option>
                        <option value="last_seen">Terakhir aktif</option>
                    </NativeSelect>
                </FilterToolbar>

                <div className="rounded-lg border border-border bg-card">
                    {guests.data.length === 0 ? (
                        <EmptyState
                            icon={UserRoundSearch}
                            title={
                                active
                                    ? 'Tidak ada tamu yang cocok dengan filter'
                                    : 'Belum ada profil tamu'
                            }
                        >
                            {active
                                ? 'Ubah atau hapus filter untuk melihat data lain.'
                                : 'Profil muncul setelah tamu membuka undangan dan mengisi nama.'}
                        </EmptyState>
                    ) : (
                        <>
                            <div className="hidden lg:block">
                                <Table>
                                    <caption className="sr-only">
                                        Daftar profil tamu
                                    </caption>
                                    <TableHeader>
                                        <TableRow className="hover:bg-transparent">
                                            <TableHead scope="col">
                                                Tamu
                                            </TableHead>
                                            <TableHead scope="col">
                                                RSVP
                                            </TableHead>
                                            <TableHead
                                                scope="col"
                                                className="text-right"
                                            >
                                                Orang
                                            </TableHead>
                                            <TableHead scope="col">
                                                Perjalanan
                                            </TableHead>
                                            <TableHead scope="col">
                                                Dibuat
                                            </TableHead>
                                            <TableHead scope="col">
                                                Terakhir aktif
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {guests.data.map((g) => (
                                            <TableRow key={g.id}>
                                                <TableCell>
                                                    <div className="flex items-center gap-2.5">
                                                        <GuestAvatar
                                                            name={g.displayName}
                                                            avatar={g.avatar}
                                                        />
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={show(
                                                                    g.id,
                                                                )}
                                                                className="block max-w-[22rem] truncate font-medium underline-offset-4 hover:underline"
                                                            >
                                                                {g.displayName}
                                                            </Link>
                                                            <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                                <span className="font-mono text-[11px] text-muted-foreground">
                                                                    {g.id.slice(
                                                                        0,
                                                                        10,
                                                                    )}
                                                                    …
                                                                </span>
                                                                <Badges g={g} />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <RsvpBadge
                                                        status={g.rsvpStatus}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {g.rsvpStatus
                                                        ? g.rsvpPartySize
                                                        : '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <Journey g={g} />
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {formatDateTime(
                                                        g.createdAt,
                                                    )}
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {formatDateTime(
                                                        g.lastSeenAt,
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                            <ul
                                className="divide-y divide-border lg:hidden"
                                aria-label="Daftar profil tamu"
                            >
                                {guests.data.map((g) => (
                                    <li key={g.id}>
                                        <Link
                                            href={show(g.id)}
                                            className="flex items-start gap-3 px-3 py-3 focus-visible:bg-muted focus-visible:outline-none"
                                        >
                                            <GuestAvatar
                                                name={g.displayName}
                                                avatar={g.avatar}
                                            />
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <p className="truncate font-medium">
                                                    {g.displayName}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-1">
                                                    <RsvpBadge
                                                        status={g.rsvpStatus}
                                                    />
                                                    {g.rsvpStatus &&
                                                        g.rsvpStatus !==
                                                            'not_attending' && (
                                                            <span className="text-xs text-muted-foreground">
                                                                {
                                                                    g.rsvpPartySize
                                                                }{' '}
                                                                orang
                                                            </span>
                                                        )}
                                                    <Badges g={g} />
                                                </div>
                                                <Journey g={g} />
                                                <p className="text-xs text-muted-foreground">
                                                    Dibuat{' '}
                                                    {formatDateTime(
                                                        g.createdAt,
                                                    )}
                                                </p>
                                            </div>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>

                <DataPagination
                    page={guests}
                    label="tamu"
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />
            </div>
        </>
    );
}

GuestsIndex.layout = {
    breadcrumbs: [{ title: 'Data Tamu', href: index() }],
};
