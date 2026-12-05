import { Head, Link, router, setLayoutProps, usePoll } from '@inertiajs/react';
import {
    CheckCheck,
    Download,
    FileArchive,
    Eye,
    EyeOff,
    Flag,
    HardDrive,
    Inbox,
    Mail,
    MailOpen,
    Star,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DataPagination } from '@/components/data-pagination';
import { DateRange } from '@/components/date-range';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { FilterToolbar } from '@/components/filter-toolbar';
import { GuestAvatar } from '@/components/guest-avatar';
import { MemoryPreview } from '@/components/memory-preview';
import { PageHeader } from '@/components/page-header';
import { DemoBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { useQueryFilters } from '@/hooks/use-query-filters';
import type { MemoryKind } from '@/lib/format';
import {
    formatBytes,
    formatDateTime,
    MEMORY_KINDS,
    numberFormat,
} from '@/lib/format';
import type { Paginated } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { memoriesText } from '@/routes/exports';
import { download, store } from '@/routes/exports/memories';
import { show as guestShow } from '@/routes/guests';
import { flag, index, media, read } from '@/routes/memories';

type Row = {
    id: string;
    profileId: string;
    displayName: string;
    avatar: string;
    isDemo: boolean;
    version: number;
    remaining: number;
    text: string | null;
    mime: string | null;
    bytes: number;
    durationMs: number | null;
    width: number | null;
    height: number | null;
    submittedAt: string;
    read: boolean;
    favorite: boolean;
    flagged: boolean;
    public: boolean;
    hidden: boolean;
};
type ExportRow = {
    id: string;
    kind: MemoryKind | 'all';
    status: 'queued' | 'running' | 'ready' | 'failed' | 'expired';
    fileCount: number;
    bytes: number;
    error: string | null;
    requestedBy: string;
    createdAt: string;
    expiresAt: string | null;
    selection: number | null;
};
type Summary = {
    text: number;
    audio: number;
    video: number;
    unread: number;
    storageBytes: number;
    storageLimitBytes: number;
};
type Filters = Record<string, string | undefined>;

const DESCRIPTIONS: Record<MemoryKind, string> = {
    text: 'Ucapan tertulis dari tamu. Privat: hanya admin yang melihat, tidak ada dinding ucapan publik.',
    audio: 'Rekaman suara maks. 10 detik / 100 KB. Diputar dari server hanya setelah tombol Putar ditekan.',
    video: 'Video kenangan maks. 5 detik / 500 KB. Diputar dari server hanya setelah tombol Putar ditekan.',
};
const EXPORT_LABELS: Record<ExportRow['status'], string> = {
    queued: 'Dalam antrean',
    running: 'Sedang dibuat',
    ready: 'Siap diunduh',
    failed: 'Gagal',
    expired: 'Kedaluwarsa',
};

function toggle(
    memory: Row,
    name: 'read' | 'favorite' | 'flagged' | 'hidden',
    value: boolean,
) {
    router.post(
        flag({ memory: memory.id, flag: name }).url,
        { value },
        { preserveScroll: true, preserveState: true },
    );
}

function Flags({ m, title }: { m: Row; title: string }) {
    return (
        <div className="flex items-center gap-0.5">
            <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-pressed={m.read}
                aria-label={`${m.read ? 'Tandai belum dibaca' : 'Tandai sudah dibaca'}: ${title}`}
                title={m.read ? 'Sudah dibaca' : 'Belum dibaca'}
                onClick={() => toggle(m, 'read', !m.read)}
            >
                {m.read ? (
                    <MailOpen className="text-muted-foreground" />
                ) : (
                    <Mail className="text-sky-700 dark:text-sky-300" />
                )}
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-pressed={m.favorite}
                aria-label={`Favorit: ${title}`}
                title="Favorit"
                onClick={() => toggle(m, 'favorite', !m.favorite)}
            >
                <Star
                    className={cn(
                        m.favorite
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-muted-foreground',
                    )}
                />
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-pressed={m.flagged}
                aria-label={`Tandai perlu ditinjau: ${title}`}
                title="Perlu ditinjau (moderasi)"
                onClick={() => toggle(m, 'flagged', !m.flagged)}
            >
                <Flag
                    className={cn(
                        m.flagged
                            ? 'fill-red-500 text-red-600'
                            : 'text-muted-foreground',
                    )}
                />
            </Button>
            {m.public && (
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-pressed={m.hidden}
                    aria-label={`${m.hidden ? 'Tampilkan lagi di' : 'Sembunyikan dari'} Doa-doa Baik: ${title}`}
                    title={
                        m.hidden
                            ? 'Disembunyikan dari Doa-doa Baik'
                            : 'Tampil di Doa-doa Baik (publik)'
                    }
                    onClick={() => toggle(m, 'hidden', !m.hidden)}
                >
                    {m.hidden ? (
                        <EyeOff className="text-red-600" />
                    ) : (
                        <Eye className="text-emerald-700 dark:text-emerald-300" />
                    )}
                </Button>
            )}
        </div>
    );
}

function Content({ kind, m }: { kind: MemoryKind; m: Row }) {
    const [expanded, setExpanded] = useState(false);

    if (kind === 'text') {
        const long = (m.text ?? '').length > 160;

        return (
            <div className="max-w-xl min-w-0">
                {/* Plain text: React escapes it; line breaks kept with whitespace-pre-line. */}
                <p
                    className={cn(
                        'text-sm break-words whitespace-pre-line',
                        !expanded && 'line-clamp-3',
                    )}
                >
                    {m.text}
                </p>
                {long && (
                    <button
                        type="button"
                        className="mt-0.5 text-xs font-medium underline underline-offset-4"
                        onClick={() => setExpanded(!expanded)}
                    >
                        {expanded ? 'Ringkas' : 'Baca semua'}
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <MemoryPreview
                kind={kind}
                src={media(m.id).url}
                title={m.displayName}
                durationMs={m.durationMs}
            />
            <span className="text-xs text-muted-foreground tabular-nums">
                {formatBytes(m.bytes)}
                {m.width ? ` · ${m.width}×${m.height}` : ''}
            </span>
            <a
                href={media(m.id, { query: { download: 1 } }).url}
                className="inline-flex items-center gap-1 text-xs font-medium underline-offset-4 hover:underline"
            >
                <Download className="size-3.5" aria-hidden="true" />
                Unduh
            </a>
        </div>
    );
}

export default function MemoriesIndex({
    kind,
    memories,
    filters,
    summary,
    exports,
    maxSelected,
}: {
    kind: MemoryKind;
    memories: Paginated<Row>;
    filters: Filters;
    summary: Summary;
    exports: ExportRow[];
    maxSelected: number;
}) {
    setLayoutProps({
        breadcrumbs: [{ title: MEMORY_KINDS[kind].title, href: index(kind) }],
    });
    const apply = useQueryFilters(index(kind).url, filters);
    const [selected, setSelected] = useState<string[]>([]);
    const [exportError, setExportError] = useState<string | null>(null);
    const active = [
        'q',
        'read',
        'favorite',
        'flagged',
        'status',
        'source',
        'from',
        'to',
    ].filter((k) => filters[k]).length;
    const meta = MEMORY_KINDS[kind];
    const pageIds = memories.data.map((m) => m.id);
    const allSelected =
        pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
    const busy = exports.some(
        (e) => e.status === 'queued' || e.status === 'running',
    );
    const { start, stop } = usePoll(
        3000,
        { only: ['exports'] },
        { autoStart: false },
    );

    useEffect(() => {
        if (busy) {
            start();
        } else {
            stop();
        }
    }, [busy, start, stop]);
    // Selection belongs to what is on screen: a new page or filter starts empty.
    useEffect(() => setSelected([]), [memories.current_page, filters]);

    const zip = (exportKind: ExportRow['kind'], ids?: string[]) => {
        setExportError(null);
        router.post(store(exportKind).url, ids ? { ids } : filters, {
            preserveScroll: true,
            onSuccess: () => setSelected([]),
            onError: (errors) =>
                setExportError(
                    Object.values(errors).flat()[0] ?? 'Permintaan ZIP gagal.',
                ),
        });
    };

    return (
        <>
            <Head title={meta.title} />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    title={meta.title}
                    description={DESCRIPTIONS[kind]}
                    actions={
                        <div className="flex flex-wrap gap-2">
                            {kind === 'text' && (
                                <ExportMenu
                                    url={memoriesText().url}
                                    query={filters}
                                />
                            )}
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => zip(kind)}
                                disabled={busy || memories.total === 0}
                            >
                                <FileArchive />
                                ZIP semua sesuai filter
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => zip('all')}
                                disabled={
                                    busy ||
                                    summary.text +
                                        summary.audio +
                                        summary.video ===
                                        0
                                }
                            >
                                <FileArchive />
                                ZIP semua jenis sesuai filter
                            </Button>
                        </div>
                    }
                />
                {exportError && (
                    <p
                        role="alert"
                        className="text-sm text-red-700 dark:text-red-300"
                    >
                        {exportError}
                    </p>
                )}

                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
                    {[
                        {
                            label: `${meta.title} masuk`,
                            value: numberFormat.format(summary[kind]),
                        },
                        {
                            label: 'Belum dibaca (semua jenis)',
                            value: numberFormat.format(summary.unread),
                        },
                        {
                            label: 'Cocok dengan filter',
                            value: numberFormat.format(memories.total),
                        },
                        {
                            label: 'Storage media',
                            value: `${formatBytes(summary.storageBytes)} / ${formatBytes(summary.storageLimitBytes)}`,
                        },
                    ].map((s) => (
                        <div key={s.label} className="bg-card px-4 py-3">
                            <dt className="text-xs text-muted-foreground">
                                {s.label}
                            </dt>
                            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                                {s.value}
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
                            read: undefined,
                            favorite: undefined,
                            flagged: undefined,
                            status: undefined,
                            source: undefined,
                            from: undefined,
                            to: undefined,
                        })
                    }
                >
                    <NativeSelect
                        aria-label="Status baca"
                        value={filters.read ?? ''}
                        onChange={(e) => apply({ read: e.target.value })}
                    >
                        <option value="">Semua</option>
                        <option value="unread">Belum dibaca</option>
                        <option value="read">Sudah dibaca</option>
                    </NativeSelect>
                    <NativeSelect
                        aria-label="Status kiriman"
                        value={filters.status ?? ''}
                        onChange={(e) => apply({ status: e.target.value })}
                    >
                        <option value="">Semua kiriman</option>
                        <option value="first">Kiriman pertama</option>
                        <option value="revised">Sudah direvisi</option>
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
                    {(['favorite', 'flagged'] as const).map((key) => (
                        <label
                            key={key}
                            className="flex h-9 items-center gap-2 rounded-md border border-input px-2.5 text-sm"
                        >
                            <input
                                type="checkbox"
                                checked={filters[key] === '1'}
                                onChange={(e) =>
                                    apply({
                                        [key]: e.target.checked
                                            ? '1'
                                            : undefined,
                                    })
                                }
                                className="size-4 accent-[var(--primary)]"
                            />
                            {key === 'favorite' ? 'Favorit' : 'Perlu ditinjau'}
                        </label>
                    ))}
                    <DateRange
                        label="Dikirim"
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
                    </NativeSelect>
                </FilterToolbar>

                {selected.length > 0 && (
                    <div
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
                        role="region"
                        aria-label="Aksi untuk kenangan terpilih"
                    >
                        <span className="font-medium">
                            {selected.length} dipilih
                        </span>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                router.post(
                                    read().url,
                                    { ids: selected },
                                    {
                                        preserveScroll: true,
                                        onSuccess: () => setSelected([]),
                                    },
                                )
                            }
                        >
                            <CheckCheck />
                            Tandai dibaca
                        </Button>
                        <Button
                            size="sm"
                            onClick={() => zip(kind, selected)}
                            disabled={busy || selected.length > maxSelected}
                        >
                            <FileArchive />
                            Unduh pilihan (ZIP)
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setSelected([])}
                        >
                            Batal
                        </Button>
                    </div>
                )}

                <div className="rounded-lg border border-border bg-card">
                    {memories.data.length === 0 ? (
                        <EmptyState
                            icon={Inbox}
                            title={
                                active
                                    ? 'Tidak ada kenangan yang cocok dengan filter'
                                    : `Belum ada ${meta.noun}`
                            }
                        >
                            {active
                                ? 'Ubah atau hapus filter untuk melihat data lain.'
                                : 'Kenangan muncul setelah tamu mengirimnya dari Pos Ucapan.'}
                        </EmptyState>
                    ) : (
                        <>
                            <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
                                <input
                                    type="checkbox"
                                    className="size-4 accent-[var(--primary)]"
                                    checked={allSelected}
                                    onChange={(e) =>
                                        setSelected(
                                            e.target.checked ? pageIds : [],
                                        )
                                    }
                                    aria-label="Pilih semua di halaman ini"
                                />
                                Pilih semua di halaman ini
                            </div>
                            <ul
                                className="divide-y divide-border"
                                aria-label={`Daftar ${meta.noun}`}
                            >
                                {memories.data.map((m) => (
                                    <li
                                        key={m.id}
                                        className={cn(
                                            'grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 px-3 py-3 lg:grid-cols-[auto_14rem_1fr_auto]',
                                            !m.read && 'bg-sky-500/[0.04]',
                                        )}
                                    >
                                        <input
                                            type="checkbox"
                                            className="mt-1 size-4 accent-[var(--primary)]"
                                            checked={selected.includes(m.id)}
                                            onChange={(e) =>
                                                setSelected(
                                                    e.target.checked
                                                        ? [...selected, m.id]
                                                        : selected.filter(
                                                              (id) =>
                                                                  id !== m.id,
                                                          ),
                                                )
                                            }
                                            aria-label={`Pilih ${meta.noun} dari ${m.displayName}`}
                                        />
                                        <div className="flex min-w-0 items-start gap-2.5">
                                            <GuestAvatar
                                                name={m.displayName}
                                                avatar={m.avatar}
                                            />
                                            <div className="min-w-0">
                                                <Link
                                                    href={guestShow(
                                                        m.profileId,
                                                    )}
                                                    className="block truncate font-medium underline-offset-4 hover:underline"
                                                >
                                                    {m.displayName}
                                                </Link>
                                                <p className="text-xs text-muted-foreground tabular-nums">
                                                    {formatDateTime(
                                                        m.submittedAt,
                                                    )}
                                                </p>
                                                <div className="mt-1 flex flex-wrap gap-1">
                                                    {!m.read && (
                                                        <span className="rounded-md bg-sky-600/10 px-1.5 py-0.5 text-xs font-medium text-sky-800 dark:text-sky-300">
                                                            Baru
                                                        </span>
                                                    )}
                                                    {m.version > 1 && (
                                                        <span className="rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                                                            Revisi
                                                        </span>
                                                    )}
                                                    {m.isDemo && <DemoBadge />}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-start-2 min-w-0 lg:col-start-auto">
                                            <Content kind={kind} m={m} />
                                        </div>
                                        <div className="col-start-2 lg:col-start-auto">
                                            <Flags
                                                m={m}
                                                title={m.displayName}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>

                <DataPagination
                    page={memories}
                    label={meta.noun}
                    onPerPage={(per_page) =>
                        apply({ per_page: String(per_page) })
                    }
                />

                <section
                    className="rounded-lg border border-border bg-card"
                    aria-labelledby="zip-title"
                >
                    <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
                        <HardDrive
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <h2 id="zip-title" className="text-sm font-semibold">
                            Unduhan ZIP
                        </h2>
                        <span className="text-xs text-muted-foreground">
                            Privat, butuh konfirmasi kata sandi, kedaluwarsa 24
                            jam, tercatat di audit log.
                        </span>
                    </header>
                    {exports.length === 0 ? (
                        <p className="px-4 py-3 text-sm text-muted-foreground">
                            Belum ada ZIP untuk {meta.noun}.
                        </p>
                    ) : (
                        <ul
                            className="divide-y divide-border"
                            aria-live="polite"
                        >
                            {exports.map((e) => (
                                <li
                                    key={e.id}
                                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm"
                                >
                                    <span className="min-w-0">
                                        <span className="font-medium">
                                            {EXPORT_LABELS[e.status]}
                                        </span>{' '}
                                        <span className="text-muted-foreground">
                                            ·{' '}
                                            {e.selection
                                                ? `${e.selection} pilihan`
                                                : 'sesuai filter'}{' '}
                                            {e.kind === 'all' &&
                                                '· Semua jenis '}
                                            · {e.requestedBy} ·{' '}
                                            {formatDateTime(e.createdAt)}
                                        </span>
                                        {e.error && (
                                            <span className="block text-xs text-red-700 dark:text-red-300">
                                                {e.error}
                                            </span>
                                        )}
                                    </span>
                                    {e.status === 'ready' && (
                                        <a
                                            href={download(e.id).url}
                                            className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
                                        >
                                            <Download
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                            Unduh{' '}
                                            {numberFormat.format(e.fileCount)}{' '}
                                            {e.kind === 'all' ||
                                            e.kind === 'text'
                                                ? 'kenangan'
                                                : 'berkas'}{' '}
                                            · {formatBytes(e.bytes)}
                                        </a>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}
