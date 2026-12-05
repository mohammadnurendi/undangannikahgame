import { Head, Link, router } from '@inertiajs/react';
import { CalendarRange, FlaskConical, Inbox, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import {
    Bar,
    CartesianGrid,
    Cell,
    ComposedChart,
    Legend,
    Line,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { RsvpBadge } from '@/components/status-badge';
import {
    actionLabel,
    formatDateTime,
    formatDay,
    formatBytes,
    MEMORY_KINDS,
    numberFormat,
    percent,
    STATIONS,
} from '@/lib/format';
import type { RsvpStatus } from '@/lib/labels';
import { PERIOD_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';
import { show as guestShow } from '@/routes/guests';
import { formatRupiah } from '@/components/gift-badges';
import { index as giftsIndex } from '@/routes/gifts';
import { index as memoriesIndex } from '@/routes/memories';

type Metrics = {
    period: string;
    profiles: {
        total: number;
        active: number;
        blocked: number;
        demo: number;
        sessions: number;
    };
    rsvp: {
        responses: number;
        attending: number;
        notAttending: number;
        undecided: number;
        expectedPeople: number;
        undecidedPeople: number;
    };
    journey: {
        started: number;
        completed: number;
        stations: Array<{ id: string; profiles: number }>;
    };
    memories: {
        text: number;
        audio: number;
        video: number;
        unread: number;
        storageBytes: number;
        storageLimitBytes: number;
    };
    gifts: {
        real: {
            verifiedGross: number;
            verifiedCount: number;
            pendingCount: number;
            pendingAmount: number;
        };
        test: { paidGross: number };
        needsReview: number;
    };
    expectedGuests: number;
    rsvpEnabled: boolean;
    trend: Array<{ date: string; profiles: number; rsvps: number }>;
    recentGuestActivity: Array<{
        id: string;
        action: string;
        profileId: string | null;
        profileName: string | null;
        status: RsvpStatus | null;
        createdAt: string;
    }>;
};

function Stat({
    label,
    value,
    hint,
    className,
}: {
    label: string;
    value: string;
    hint?: ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('min-w-0 bg-card px-4 py-3', className)}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {value}
            </p>
            {hint && (
                <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
            )}
        </div>
    );
}

function Panel({
    title,
    description,
    children,
    className,
}: {
    title: string;
    description?: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn('rounded-lg border border-border bg-card', className)}
        >
            <header className="border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold">{title}</h2>
                {description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        {description}
                    </p>
                )}
            </header>
            {children}
        </section>
    );
}

const PIE_COLORS = ['var(--chart-2)', 'var(--chart-4)', 'var(--chart-3)'];
const tooltipStyle = {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    color: 'var(--popover-foreground)',
    fontSize: 12,
};

export default function Dashboard({ metrics }: { metrics: Metrics }) {
    const { profiles, rsvp } = metrics;
    const distribution = [
        { name: 'Hadir', value: rsvp.attending },
        { name: 'Tidak hadir', value: rsvp.notAttending },
        { name: 'Belum memastikan', value: rsvp.undecided },
    ];
    const trendTotal = metrics.trend.reduce(
        (acc, d) => ({
            profiles: acc.profiles + d.profiles,
            rsvps: acc.rsvps + d.rsvps,
        }),
        { profiles: 0, rsvps: 0 },
    );
    const progress = Math.min(
        100,
        metrics.expectedGuests > 0
            ? (rsvp.expectedPeople / metrics.expectedGuests) * 100
            : 0,
    );

    return (
        <>
            <Head title="Overview" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <PageHeader
                    title="Overview"
                    description="Ringkasan dari data tersimpan. Profil adalah nama yang diisi sendiri oleh tamu lewat satu link publik, bukan identitas terverifikasi."
                    actions={
                        <div
                            role="group"
                            aria-label="Periode grafik"
                            className="inline-flex rounded-md border border-border p-0.5"
                        >
                            {Object.entries(PERIOD_LABELS).map(
                                ([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        aria-pressed={metrics.period === key}
                                        onClick={() =>
                                            router.get(
                                                dashboard().url,
                                                { period: key },
                                                {
                                                    preserveScroll: true,
                                                    preserveState: true,
                                                },
                                            )
                                        }
                                        className={cn(
                                            'rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                            metrics.period === key
                                                ? 'bg-primary text-primary-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {label}
                                    </button>
                                ),
                            )}
                        </div>
                    }
                />

                {(profiles.demo > 0 || !metrics.rsvpEnabled) && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                        {profiles.demo > 0 && (
                            <p className="flex items-center gap-2 rounded-md border border-sky-600/30 bg-sky-600/5 px-3 py-2 text-xs">
                                <FlaskConical
                                    className="size-4 shrink-0 text-sky-700 dark:text-sky-300"
                                    aria-hidden="true"
                                />
                                Termasuk {numberFormat.format(profiles.demo)}{' '}
                                profil DEMO (data simulasi pengembangan).
                            </p>
                        )}
                        {!metrics.rsvpEnabled && (
                            <p className="flex items-center gap-2 rounded-md border border-amber-600/30 bg-amber-500/5 px-3 py-2 text-xs">
                                <Lock
                                    className="size-4 shrink-0 text-amber-700 dark:text-amber-300"
                                    aria-hidden="true"
                                />
                                Penerimaan RSVP dari tamu sedang ditutup
                                (Pengaturan).
                            </p>
                        )}
                    </div>
                )}

                <Panel
                    title="Tamu"
                    description="Satu orang bisa membuat lebih dari satu profil, dan satu profil bisa mewakili beberapa orang."
                >
                    {/* gap-px over a border-coloured background draws the dividers */}
                    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-lg bg-border lg:grid-cols-4">
                        <Stat
                            label="Profil tamu"
                            value={numberFormat.format(profiles.total)}
                            hint="Total yang pernah dibuat"
                        />
                        <Stat
                            label="Profil aktif"
                            value={numberFormat.format(profiles.active)}
                            hint="Tidak diblokir"
                        />
                        <Stat
                            label="Profil diblokir"
                            value={numberFormat.format(profiles.blocked)}
                            hint="Profil atau sesinya diblokir"
                        />
                        <Stat
                            label="Sesi browser"
                            value={numberFormat.format(profiles.sessions)}
                            hint="Bukan jumlah orang atau HP"
                        />
                    </div>
                </Panel>

                <div className="grid gap-5 xl:grid-cols-3">
                    <Panel title="Kehadiran (RSVP)" className="xl:col-span-2">
                        <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
                            <Stat
                                label="RSVP masuk"
                                value={numberFormat.format(rsvp.responses)}
                                hint={`${percent(rsvp.responses, profiles.total)} dari profil`}
                            />
                            <Stat
                                label="Hadir"
                                value={numberFormat.format(rsvp.attending)}
                                hint="jawaban"
                            />
                            <Stat
                                label="Tidak hadir"
                                value={numberFormat.format(rsvp.notAttending)}
                                hint="jawaban"
                            />
                            <Stat
                                label="Belum memastikan"
                                value={numberFormat.format(rsvp.undecided)}
                                hint="jawaban"
                            />
                        </div>
                        <div className="grid gap-4 p-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <p className="text-xs text-muted-foreground">
                                    Perkiraan orang hadir
                                </p>
                                <p className="text-3xl font-semibold tracking-tight tabular-nums">
                                    {numberFormat.format(rsvp.expectedPeople)}
                                    <span className="ml-1 text-sm font-normal text-muted-foreground">
                                        /{' '}
                                        {numberFormat.format(
                                            metrics.expectedGuests,
                                        )}{' '}
                                        target
                                    </span>
                                </p>
                                <div
                                    className="h-2 overflow-hidden rounded-full bg-muted"
                                    role="progressbar"
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={Math.round(progress)}
                                    aria-label="Perkiraan hadir terhadap target estimasi"
                                >
                                    <div
                                        className="h-full rounded-full bg-primary"
                                        style={{ width: `${progress}%` }}
                                    />
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Hanya dari jawaban{' '}
                                    <strong className="font-medium text-foreground">
                                        Hadir
                                    </strong>
                                    . Target{' '}
                                    {numberFormat.format(
                                        metrics.expectedGuests,
                                    )}{' '}
                                    adalah estimasi acara, bukan jumlah profil.
                                </p>
                            </div>
                            <dl className="grid content-start gap-2 text-sm">
                                <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 rounded-md bg-muted/60 px-3 py-2">
                                    <dt className="text-muted-foreground">
                                        Orang dari jawaban belum memastikan
                                    </dt>
                                    <dd className="font-medium tabular-nums">
                                        {numberFormat.format(
                                            rsvp.undecidedPeople,
                                        )}
                                    </dd>
                                </div>
                                <p className="px-1 text-xs text-muted-foreground">
                                    Tidak dijumlahkan ke perkiraan hadir.
                                </p>
                                <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 rounded-md border border-dashed border-border px-3 py-2">
                                    <dt className="text-muted-foreground">
                                        Kehadiran aktual (check-in)
                                    </dt>
                                    <dd className="text-muted-foreground">
                                        Belum tersedia
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </Panel>

                    <Panel title="Distribusi status RSVP">
                        {rsvp.responses === 0 ? (
                            <EmptyState icon={Inbox} title="Belum ada RSVP">
                                Distribusi muncul setelah tamu mengisi Buku
                                Tamu.
                            </EmptyState>
                        ) : (
                            <div
                                className="h-64 p-2"
                                role="img"
                                aria-label={`Hadir ${rsvp.attending}, tidak hadir ${rsvp.notAttending}, belum memastikan ${rsvp.undecided} jawaban.`}
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={distribution}
                                            dataKey="value"
                                            nameKey="name"
                                            innerRadius="55%"
                                            outerRadius="80%"
                                            paddingAngle={2}
                                            stroke="var(--card)"
                                            isAnimationActive={false}
                                        >
                                            {distribution.map((entry, i) => (
                                                <Cell
                                                    key={entry.name}
                                                    fill={PIE_COLORS[i]}
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            contentStyle={tooltipStyle}
                                            formatter={(v) => [
                                                `${numberFormat.format(Number(v))} jawaban (${percent(Number(v), rsvp.responses)})`,
                                                '',
                                            ]}
                                        />
                                        <Legend
                                            iconType="circle"
                                            wrapperStyle={{ fontSize: 12 }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </Panel>
                </div>

                <Panel
                    title="Perjalanan game"
                    description="Dari progres yang tersimpan di server. Main ulang tidak mengurangi angka ini."
                >
                    <div className="grid gap-px bg-border md:grid-cols-[minmax(0,14rem)_1fr]">
                        <div className="grid grid-cols-2 gap-px md:grid-cols-1">
                            <Stat
                                label="Mulai berjalan"
                                value={numberFormat.format(
                                    metrics.journey.started,
                                )}
                                hint={`${percent(metrics.journey.started, profiles.total)} dari profil`}
                            />
                            <Stat
                                label="Sampai Pelaminan"
                                value={numberFormat.format(
                                    metrics.journey.completed,
                                )}
                                hint={`${percent(metrics.journey.completed, profiles.total)} dari profil`}
                            />
                        </div>
                        <ol
                            className="space-y-2.5 bg-card px-4 py-3"
                            aria-label="Jumlah profil yang mencapai tiap pos"
                        >
                            {metrics.journey.stations.map((s, i) => {
                                const title =
                                    STATIONS.find((x) => x.id === s.id)
                                        ?.title ?? s.id;
                                const width =
                                    profiles.total > 0
                                        ? (s.profiles / profiles.total) * 100
                                        : 0;

                                return (
                                    <li key={s.id} className="text-sm">
                                        <div className="flex justify-between gap-3">
                                            <span>
                                                <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                                                    {String(i + 1).padStart(
                                                        2,
                                                        '0',
                                                    )}
                                                </span>
                                                {title}
                                            </span>
                                            <span className="text-muted-foreground tabular-nums">
                                                {numberFormat.format(
                                                    s.profiles,
                                                )}{' '}
                                                profil
                                            </span>
                                        </div>
                                        <div
                                            className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                                            aria-hidden="true"
                                        >
                                            <div
                                                className="h-full rounded-full bg-[var(--chart-1)]"
                                                style={{ width: `${width}%` }}
                                            />
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    </div>
                </Panel>

                <Panel
                    title="Kenangan"
                    description="Ucapan, voice note dan video yang aktif. Privat: hanya admin yang bisa membuka."
                >
                    <div className="grid grid-cols-2 gap-px border-b border-border bg-border lg:grid-cols-4">
                        {(['text', 'audio', 'video'] as const).map((k) => (
                            <Link
                                key={k}
                                href={memoriesIndex(k)}
                                className="min-w-0 bg-card px-4 py-3 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <p className="text-xs text-muted-foreground">
                                    {MEMORY_KINDS[k].title}
                                </p>
                                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                                    {numberFormat.format(metrics.memories[k])}
                                </p>
                            </Link>
                        ))}
                        <Stat
                            label="Belum dibaca"
                            value={numberFormat.format(metrics.memories.unread)}
                            hint="Semua jenis kenangan"
                        />
                    </div>
                    <div className="space-y-1.5 px-4 py-3">
                        <div className="flex justify-between gap-3 text-sm">
                            <span className="text-muted-foreground">
                                Storage media
                            </span>
                            <span className="tabular-nums">
                                {formatBytes(metrics.memories.storageBytes)} /{' '}
                                {formatBytes(
                                    metrics.memories.storageLimitBytes,
                                )}
                            </span>
                        </div>
                        <div
                            className="h-2 overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-label="Pemakaian storage media"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(
                                (metrics.memories.storageBytes /
                                    Math.max(
                                        1,
                                        metrics.memories.storageLimitBytes,
                                    )) *
                                    100,
                            )}
                        >
                            <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                    width: `${Math.min(100, (metrics.memories.storageBytes / Math.max(1, metrics.memories.storageLimitBytes)) * 100)}%`,
                                }}
                            />
                        </div>
                    </div>
                </Panel>

                <Panel
                    title="Wedding Gift"
                    description="Hanya uang nyata yang sudah diterima atau diverifikasi. Biaya dan dana bersih tidak diketahui sampai dicatat."
                >
                    <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
                        <Link
                            href={giftsIndex()}
                            className="min-w-0 bg-card px-4 py-3 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                            <p className="text-xs text-muted-foreground">
                                Diterima (
                                {numberFormat.format(
                                    metrics.gifts.real.verifiedCount,
                                )}
                                )
                            </p>
                            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums">
                                {formatRupiah(metrics.gifts.real.verifiedGross)}
                            </p>
                        </Link>
                        <Stat
                            label="Transfer menunggu dicocokkan"
                            value={formatRupiah(
                                metrics.gifts.real.pendingAmount,
                            )}
                            hint={`${numberFormat.format(metrics.gifts.real.pendingCount)} konfirmasi`}
                        />
                        <Stat
                            label="Perlu ditinjau"
                            value={numberFormat.format(
                                metrics.gifts.needsReview,
                            )}
                            hint="Buka Wedding Gift"
                        />
                        <Stat
                            label="Uang uji (bukan sungguhan)"
                            value={formatRupiah(metrics.gifts.test.paidGross)}
                            hint="Simulasi/sandbox, tidak dijumlahkan"
                        />
                    </div>
                </Panel>

                <Panel
                    title={`Tren ${PERIOD_LABELS[metrics.period]} terakhir`}
                    description="Profil baru dan pembaruan RSVP per hari (WIB)."
                >
                    {trendTotal.profiles + trendTotal.rsvps === 0 ? (
                        <EmptyState
                            icon={CalendarRange}
                            title="Tidak ada aktivitas di periode ini"
                        />
                    ) : (
                        <div
                            className="h-72 p-2 pr-4"
                            role="img"
                            aria-label={`${trendTotal.profiles} profil baru dan ${trendTotal.rsvps} pembaruan RSVP dalam ${PERIOD_LABELS[metrics.period]} terakhir.`}
                        >
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart
                                    data={metrics.trend}
                                    margin={{
                                        top: 8,
                                        right: 4,
                                        left: -16,
                                        bottom: 0,
                                    }}
                                >
                                    <CartesianGrid
                                        vertical={false}
                                        stroke="var(--border)"
                                    />
                                    <XAxis
                                        dataKey="date"
                                        tickFormatter={formatDay}
                                        tick={{
                                            fontSize: 11,
                                            fill: 'var(--muted-foreground)',
                                        }}
                                        tickLine={false}
                                        axisLine={false}
                                        minTickGap={24}
                                    />
                                    <YAxis
                                        allowDecimals={false}
                                        tick={{
                                            fontSize: 11,
                                            fill: 'var(--muted-foreground)',
                                        }}
                                        tickLine={false}
                                        axisLine={false}
                                        width={40}
                                    />
                                    <Tooltip
                                        contentStyle={tooltipStyle}
                                        labelFormatter={(d) =>
                                            typeof d === 'string'
                                                ? formatDay(d)
                                                : ''
                                        }
                                        cursor={{ fill: 'var(--muted)' }}
                                    />
                                    <Legend
                                        iconType="circle"
                                        wrapperStyle={{ fontSize: 12 }}
                                    />
                                    <Bar
                                        dataKey="profiles"
                                        name="Profil baru"
                                        fill="var(--chart-1)"
                                        radius={[3, 3, 0, 0]}
                                        maxBarSize={28}
                                        isAnimationActive={false}
                                    />
                                    <Line
                                        dataKey="rsvps"
                                        name="Pembaruan RSVP"
                                        stroke="var(--chart-2)"
                                        strokeWidth={2}
                                        dot={false}
                                        type="monotone"
                                        isAnimationActive={false}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </Panel>

                <Panel title="Aktivitas tamu terbaru">
                    {metrics.recentGuestActivity.length === 0 ? (
                        <EmptyState
                            icon={Inbox}
                            title="Belum ada aktivitas tamu"
                        />
                    ) : (
                        <ul className="divide-y divide-border">
                            {metrics.recentGuestActivity.map((a) => (
                                <li
                                    key={a.id}
                                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-sm"
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        {a.profileId && a.profileName ? (
                                            <Link
                                                href={guestShow(a.profileId)}
                                                className="truncate font-medium underline-offset-4 hover:underline"
                                            >
                                                {a.profileName}
                                            </Link>
                                        ) : (
                                            <span className="text-muted-foreground">
                                                Tamu
                                            </span>
                                        )}
                                        <span className="text-muted-foreground">
                                            {actionLabel(a.action)}
                                        </span>
                                        {a.status && (
                                            <RsvpBadge status={a.status} />
                                        )}
                                    </span>
                                    <time
                                        dateTime={a.createdAt}
                                        className="text-xs text-muted-foreground tabular-nums"
                                    >
                                        {formatDateTime(a.createdAt)}
                                    </time>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Overview', href: dashboard() }],
};
