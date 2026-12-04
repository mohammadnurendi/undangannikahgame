import { Head, Link } from '@inertiajs/react';
import { Activity, ShieldCheck, UserPlus, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    actionLabel,
    ACTOR_LABELS,
    formatDateTime,
    numberFormat,
} from '@/lib/format';
import { dashboard } from '@/routes';
import { index as auditLog } from '@/routes/audit-log';

type Props = {
    stats: {
        guestProfiles: number;
        browserSessions: number;
        profilesLast24h: number;
        admins: number;
        adminsWithTwoFactor: number;
    };
    recentActivity: Array<{
        id: number;
        actor_type: string;
        action: string;
        created_at: string;
    }>;
};

function Stat({
    title,
    value,
    hint,
    icon: Icon,
}: {
    title: string;
    value: string;
    hint: string;
    icon: LucideIcon;
}) {
    return (
        <Card className="gap-2 py-5">
            <CardHeader className="flex flex-row items-center justify-between px-5">
                <CardDescription>{title}</CardDescription>
                <Icon
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                />
            </CardHeader>
            <CardContent className="px-5">
                <p className="text-2xl font-semibold tabular-nums">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            </CardContent>
        </Card>
    );
}

export default function Dashboard({ stats, recentActivity }: Props) {
    return (
        <>
            <Head title="Overview" />
            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <div>
                    <h1 className="text-xl font-semibold">Overview</h1>
                    <p className="text-sm text-muted-foreground">
                        Data nyata dari database. RSVP, kenangan, dan hadiah
                        muncul setelah fiturnya dibangun (Phase 2–5).
                    </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Stat
                        title="Profil tamu"
                        value={numberFormat.format(stats.guestProfiles)}
                        hint="Nama diisi sendiri oleh tamu"
                        icon={Users}
                    />
                    <Stat
                        title="Sesi browser"
                        value={numberFormat.format(stats.browserSessions)}
                        hint="Bukan jumlah orang atau perangkat"
                        icon={Activity}
                    />
                    <Stat
                        title="Profil baru 24 jam"
                        value={numberFormat.format(stats.profilesLast24h)}
                        hint="Sejak 24 jam terakhir"
                        icon={UserPlus}
                    />
                    <Stat
                        title="Admin dengan 2FA"
                        value={`${stats.adminsWithTwoFactor} / ${stats.admins}`}
                        hint="Semua admin wajib 2FA"
                        icon={ShieldCheck}
                    />
                </div>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-base">
                            Aktivitas terbaru
                        </CardTitle>
                        <Link
                            href={auditLog()}
                            className="text-sm text-primary underline-offset-4 hover:underline"
                        >
                            Lihat audit log
                        </Link>
                    </CardHeader>
                    <CardContent>
                        {recentActivity.length === 0 ? (
                            <p className="py-6 text-center text-sm text-muted-foreground">
                                Belum ada aktivitas.
                            </p>
                        ) : (
                            <ul className="divide-y divide-border">
                                {recentActivity.map((entry) => (
                                    <li
                                        key={entry.id}
                                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                                    >
                                        <span>
                                            <span className="text-muted-foreground">
                                                {ACTOR_LABELS[
                                                    entry.actor_type
                                                ] ?? entry.actor_type}{' '}
                                                ·{' '}
                                            </span>
                                            {actionLabel(entry.action)}
                                        </span>
                                        <time
                                            dateTime={entry.created_at}
                                            className="text-xs text-muted-foreground tabular-nums"
                                        >
                                            {formatDateTime(entry.created_at)}
                                        </time>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Overview', href: dashboard() }],
};
