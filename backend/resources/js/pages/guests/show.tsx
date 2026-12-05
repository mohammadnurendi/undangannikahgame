import { Head, Link, setLayoutProps } from '@inertiajs/react';
import {
    Ban,
    Circle,
    CircleCheck,
    Gift,
    History,
    LockOpen,
    MessageSquareHeart,
    Pencil,
    QrCode,
    ShieldAlert,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ConfirmAction } from '@/components/confirm-action';
import { EmptyState } from '@/components/empty-state';
import { GuestAvatar } from '@/components/guest-avatar';
import { RsvpEditDialog } from '@/components/rsvp-edit-dialog';
import { BlockedBadge, DemoBadge, RsvpBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { MemoryPreview } from '@/components/memory-preview';
import type { MemoryKind } from '@/lib/format';
import {
    actionLabel,
    ACTOR_LABELS,
    formatBytes,
    formatDateTime,
    MEMORY_KINDS,
    STATIONS,
} from '@/lib/format';
import { show as giftShow } from '@/routes/gifts';
import { media as memoryMedia } from '@/routes/memories';
import {
    formatRupiah,
    GIFT_SOURCE_LABELS,
    GiftStatusBadge,
    TestMoneyBadge,
} from '@/components/gift-badges';
import type { GiftRow } from '@/pages/gifts/index';
import type { RsvpStatus } from '@/lib/labels';
import { AVATAR_LABELS } from '@/lib/labels';
import {
    block as blockProfile,
    index as guestsIndex,
    show,
    unblock as unblockProfile,
} from '@/routes/guests';
import {
    block as blockSession,
    unblock as unblockSession,
} from '@/routes/sessions';

type Props = {
    profile: {
        id: string;
        displayName: string;
        avatar: string;
        createdAt: string;
        updatedAt: string;
        lastSeenAt: string | null;
        blockedAt: string | null;
        blockReason: string | null;
        sameNameInOtherSessions: number;
    };
    session: {
        id: string;
        createdAt: string;
        lastSeenAt: string;
        expiresAt: string;
        blockedAt: string | null;
        blockReason: string | null;
        isDemo: boolean;
        profilesCreated: number;
        profiles: Array<{
            id: string;
            displayName: string;
            avatar: string;
            blocked: boolean;
            isCurrent: boolean;
        }>;
    };
    rsvp: null | {
        name: string;
        status: RsvpStatus;
        partySize: number;
        lastUpdatedBy: 'guest' | 'admin';
        createdAt: string;
        updatedAt: string;
        history: Array<{
            id: number;
            actorType: string;
            name: string;
            status: RsvpStatus;
            partySize: number;
            createdAt: string;
        }>;
    };
    maxPartySize: number;
    memories: Record<MemoryKind, MemorySlot>;
    gifts: GiftRow[];
    journey: {
        run: number;
        stationsVisited: number;
        introSeenAt: string | null;
        startedAt: string | null;
        completedAt: string | null;
        stations: Array<{ id: string; visitedAt: string | null }>;
    };
    activity: Array<{
        id: number;
        actorType: string;
        action: string;
        status: RsvpStatus | null;
        createdAt: string;
    }>;
};

function Section({
    title,
    action,
    children,
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-lg border border-border bg-card">
            <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                <h2 className="text-sm font-semibold">{title}</h2>
                {action}
            </header>
            {children}
        </section>
    );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-2 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{children}</dd>
        </div>
    );
}

type MemorySlot = {
    id: string | null;
    used: number;
    remaining: number;
    pending: boolean;
    read: boolean;
    active: {
        version: number;
        text: string | null;
        mime: string | null;
        bytes: number;
        durationMs: number | null;
        submittedAt: string;
    } | null;
};

const UPCOMING = [
    { icon: Gift, title: 'Wedding gift', phase: 'Phase 5' },
    { icon: QrCode, title: 'Check-in', phase: 'Opsional, belum dijadwalkan' },
];

export default function GuestShow({
    profile,
    session,
    rsvp,
    maxPartySize,
    journey,
    memories,
    gifts,
    activity,
}: Props) {
    const profileBlocked = profile.blockedAt !== null;
    const sessionBlocked = session.blockedAt !== null;
    setLayoutProps({
        breadcrumbs: [
            { title: 'Data Tamu', href: guestsIndex() },
            { title: profile.displayName, href: show(profile.id) },
        ],
    });

    return (
        <>
            <Head title={profile.displayName} />
            <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <GuestAvatar
                            name={profile.displayName}
                            avatar={profile.avatar}
                            className="size-11 text-base"
                        />
                        <div className="min-w-0">
                            <h1 className="truncate text-xl font-semibold tracking-tight">
                                {profile.displayName}
                            </h1>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <RsvpBadge status={rsvp?.status ?? null} />
                                {profileBlocked && <BlockedBadge />}
                                {sessionBlocked && (
                                    <BlockedBadge label="Sesi diblokir" />
                                )}
                                {session.isDemo && <DemoBadge />}
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {profileBlocked ? (
                            <ConfirmAction
                                trigger={
                                    <Button variant="outline" size="sm">
                                        <LockOpen />
                                        Buka blokir profil
                                    </Button>
                                }
                                title="Buka blokir profil ini?"
                                description={
                                    <p>
                                        Tamu bisa kembali memakai profil “
                                        {profile.displayName}”. Tindakan dicatat
                                        di audit log.
                                    </p>
                                }
                                confirmLabel="Buka blokir"
                                action={unblockProfile(profile.id)}
                            />
                        ) : (
                            <ConfirmAction
                                trigger={
                                    <Button variant="outline" size="sm">
                                        <Ban />
                                        Blokir profil
                                    </Button>
                                }
                                title="Blokir profil ini?"
                                description={
                                    <>
                                        <p>
                                            Hanya profil “{profile.displayName}”
                                            yang diblokir. Server akan menolak
                                            semua aksi profil ini (RSVP, ubah
                                            nama). Profil lain di sesi yang sama
                                            tetap bisa dipakai.
                                        </p>
                                        <p>
                                            Tidak ada data yang dihapus; blokir
                                            bisa dibuka kembali.
                                        </p>
                                    </>
                                }
                                confirmLabel="Blokir profil"
                                destructive
                                withReason
                                action={blockProfile(profile.id)}
                            />
                        )}
                    </div>
                </div>

                {profile.sameNameInOtherSessions > 0 && (
                    <p className="flex items-start gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                        <ShieldAlert
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden="true"
                        />
                        Nama yang sama dipakai di{' '}
                        {profile.sameNameInOtherSessions} profil pada sesi
                        browser lain. Ini bukan bukti orang yang sama; profil
                        tidak digabung otomatis.
                    </p>
                )}

                <div className="grid gap-4 xl:grid-cols-3">
                    <div className="grid content-start gap-4 xl:col-span-2">
                        <Section title="Profil">
                            <dl className="divide-y divide-border">
                                <Field label="Nama (diisi tamu)">
                                    {profile.displayName}
                                </Field>
                                <Field label="Karakter">
                                    {AVATAR_LABELS[profile.avatar] ??
                                        profile.avatar}
                                </Field>
                                <Field label="Guest ID">
                                    <span className="font-mono text-xs">
                                        {profile.id}
                                    </span>
                                </Field>
                                <Field label="Dibuat">
                                    {formatDateTime(profile.createdAt)}
                                </Field>
                                <Field label="Terakhir terlihat">
                                    {formatDateTime(profile.lastSeenAt)}{' '}
                                    <span className="text-xs text-muted-foreground">
                                        (dicatat paling sering tiap 10 menit)
                                    </span>
                                </Field>
                                {profileBlocked && (
                                    <Field label="Diblokir">
                                        {formatDateTime(profile.blockedAt)}
                                        {profile.blockReason && (
                                            <span className="block text-muted-foreground">
                                                Alasan: {profile.blockReason}
                                            </span>
                                        )}
                                    </Field>
                                )}
                            </dl>
                        </Section>

                        <Section
                            title="Perjalanan game"
                            action={
                                <span className="text-xs text-muted-foreground tabular-nums">
                                    {journey.stationsVisited}/{STATIONS.length}{' '}
                                    pos
                                    {journey.run > 1 &&
                                        ` · main ke-${journey.run}`}
                                </span>
                            }
                        >
                            <ol
                                className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-3"
                                aria-label="Pos pada perjalanan saat ini"
                            >
                                {STATIONS.map((s, i) => {
                                    const visit = journey.stations.find(
                                        (x) => x.id === s.id,
                                    );
                                    const done = Boolean(visit?.visitedAt);

                                    return (
                                        <li
                                            key={s.id}
                                            className="flex min-w-0 items-start gap-2 bg-card px-3 py-2.5 text-sm"
                                        >
                                            {done ? (
                                                <CircleCheck
                                                    className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                                    aria-label="Sudah dikunjungi"
                                                />
                                            ) : (
                                                <Circle
                                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                                    aria-label="Belum dikunjungi"
                                                />
                                            )}
                                            <span className="min-w-0">
                                                <span className="block font-medium">
                                                    {String(i + 1).padStart(
                                                        2,
                                                        '0',
                                                    )}{' '}
                                                    {s.title}
                                                </span>
                                                <span className="block text-xs text-muted-foreground">
                                                    {done
                                                        ? formatDateTime(
                                                              visit?.visitedAt,
                                                          )
                                                        : 'Belum'}
                                                </span>
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                            <dl className="divide-y divide-border">
                                <Field label="Mulai berjalan">
                                    {journey.startedAt
                                        ? formatDateTime(journey.startedAt)
                                        : 'Belum mulai'}
                                </Field>
                                <Field label="Sampai Pelaminan">
                                    {journey.completedAt
                                        ? formatDateTime(journey.completedAt)
                                        : 'Belum'}
                                    {journey.completedAt && journey.run > 1 && (
                                        <span className="block text-xs text-muted-foreground">
                                            Pertama kali selesai; tamu sedang
                                            main ulang.
                                        </span>
                                    )}
                                </Field>
                                <Field label="Sambutan pengantin">
                                    {journey.introSeenAt
                                        ? `Sudah diputar (${formatDateTime(journey.introSeenAt)})`
                                        : 'Belum diputar'}
                                </Field>
                            </dl>
                        </Section>

                        <Section
                            title="RSVP"
                            action={
                                <RsvpEditDialog
                                    profileId={profile.id}
                                    maxPartySize={maxPartySize}
                                    defaults={
                                        rsvp
                                            ? {
                                                  name: rsvp.name,
                                                  status: rsvp.status,
                                                  partySize: rsvp.partySize,
                                              }
                                            : {
                                                  name: profile.displayName,
                                                  status: 'attending',
                                                  partySize: 1,
                                              }
                                    }
                                    trigger={
                                        <Button variant="ghost" size="sm">
                                            <Pencil />
                                            {rsvp ? 'Ubah' : 'Catat RSVP'}
                                        </Button>
                                    }
                                />
                            }
                        >
                            {rsvp ? (
                                <>
                                    <dl className="divide-y divide-border">
                                        <Field label="Nama di RSVP">
                                            {rsvp.name}
                                        </Field>
                                        <Field label="Status">
                                            <RsvpBadge status={rsvp.status} />
                                        </Field>
                                        <Field label="Jumlah orang">
                                            {rsvp.status === 'not_attending'
                                                ? '0 (tidak hadir)'
                                                : `${rsvp.partySize} orang`}
                                        </Field>
                                        <Field label="Terakhir diubah">
                                            {formatDateTime(rsvp.updatedAt)}{' '}
                                            oleh{' '}
                                            {rsvp.lastUpdatedBy === 'admin'
                                                ? 'admin'
                                                : 'tamu'}
                                        </Field>
                                    </dl>
                                    <div className="border-t border-border px-4 py-3">
                                        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                            <History
                                                className="size-3.5"
                                                aria-hidden="true"
                                            />
                                            Riwayat perubahan
                                        </h3>
                                        <ol className="space-y-1.5">
                                            {rsvp.history.map((h) => (
                                                <li
                                                    key={h.id}
                                                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                                                >
                                                    <RsvpBadge
                                                        status={h.status}
                                                    />
                                                    <span className="tabular-nums">
                                                        {h.status ===
                                                        'not_attending'
                                                            ? '0'
                                                            : h.partySize}{' '}
                                                        orang
                                                    </span>
                                                    <span className="text-xs text-muted-foreground">
                                                        oleh{' '}
                                                        {ACTOR_LABELS[
                                                            h.actorType
                                                        ]?.toLowerCase() ??
                                                            h.actorType}{' '}
                                                        ·{' '}
                                                        {formatDateTime(
                                                            h.createdAt,
                                                        )}
                                                    </span>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>
                                </>
                            ) : (
                                <EmptyState
                                    icon={History}
                                    title="Belum ada RSVP"
                                >
                                    Tamu belum mengisi Buku Tamu. Admin dapat
                                    mencatat RSVP (misalnya konfirmasi lewat
                                    telepon).
                                </EmptyState>
                            )}
                        </Section>

                        <Section title="Hadiah">
                            {gifts.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-muted-foreground">
                                    Belum ada hadiah atas nama profil ini.
                                    Hadiah anonim tidak ditampilkan di sini.
                                </p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {gifts.map((g) => (
                                        <li
                                            key={g.id}
                                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                                        >
                                            <Link
                                                href={giftShow(g.id)}
                                                className="font-medium tabular-nums underline-offset-4 hover:underline"
                                            >
                                                {formatRupiah(g.amount)}
                                            </Link>
                                            <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                                {GIFT_SOURCE_LABELS[g.source]}
                                                <GiftStatusBadge
                                                    status={g.status}
                                                />
                                                {g.testMoney && (
                                                    <TestMoneyBadge />
                                                )}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Section>

                        <Section title="Kenangan">
                            <ul className="divide-y divide-border">
                                {(['text', 'audio', 'video'] as const).map(
                                    (k) => {
                                        const slot = memories[k];

                                        return (
                                            <li
                                                key={k}
                                                className="grid gap-1.5 px-4 py-3 text-sm sm:grid-cols-[9rem_1fr]"
                                            >
                                                <div>
                                                    <p className="flex items-center gap-1.5 font-medium">
                                                        <MessageSquareHeart
                                                            className="size-4 text-muted-foreground"
                                                            aria-hidden="true"
                                                        />
                                                        {MEMORY_KINDS[k].title}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">
                                                        Sisa kirim:{' '}
                                                        {slot.remaining} dari 2
                                                        {slot.pending &&
                                                            ' · sedang diproses'}
                                                    </p>
                                                </div>
                                                {slot.active ? (
                                                    <div className="min-w-0 space-y-1">
                                                        {k === 'text' ? (
                                                            <p className="break-words whitespace-pre-line">
                                                                {
                                                                    slot.active
                                                                        .text
                                                                }
                                                            </p>
                                                        ) : (
                                                            slot.id && (
                                                                <MemoryPreview
                                                                    kind={k}
                                                                    src={
                                                                        memoryMedia(
                                                                            slot.id,
                                                                        ).url
                                                                    }
                                                                    title={
                                                                        profile.displayName
                                                                    }
                                                                    durationMs={
                                                                        slot
                                                                            .active
                                                                            .durationMs
                                                                    }
                                                                />
                                                            )
                                                        )}
                                                        <p className="text-xs text-muted-foreground">
                                                            {slot.active
                                                                .version > 1
                                                                ? 'Revisi'
                                                                : 'Kiriman pertama'}{' '}
                                                            ·{' '}
                                                            {formatDateTime(
                                                                slot.active
                                                                    .submittedAt,
                                                            )}
                                                            {k !== 'text' &&
                                                                ` · ${formatBytes(slot.active.bytes)}`}
                                                            {slot.read
                                                                ? ' · sudah dibaca'
                                                                : ' · belum dibaca'}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <p className="text-muted-foreground">
                                                        Belum dikirim
                                                    </p>
                                                )}
                                            </li>
                                        );
                                    },
                                )}
                            </ul>
                        </Section>

                        <Section title="Aktivitas tercatat">
                            {activity.length === 0 ? (
                                <EmptyState
                                    icon={History}
                                    title="Belum ada aktivitas tercatat"
                                />
                            ) : (
                                <ol className="divide-y divide-border">
                                    {activity.map((a) => (
                                        <li
                                            key={a.id}
                                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
                                        >
                                            <span className="flex items-center gap-2">
                                                <span className="text-muted-foreground">
                                                    {ACTOR_LABELS[
                                                        a.actorType
                                                    ] ?? a.actorType}
                                                </span>
                                                {actionLabel(a.action)}
                                                {a.status && (
                                                    <RsvpBadge
                                                        status={a.status}
                                                    />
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
                                </ol>
                            )}
                        </Section>
                    </div>

                    <div className="grid content-start gap-4">
                        <Section title="Sesi browser">
                            <dl className="divide-y divide-border">
                                <Field label="Dibuat">
                                    {formatDateTime(session.createdAt)}
                                </Field>
                                <Field label="Terakhir terlihat">
                                    {formatDateTime(session.lastSeenAt)}
                                </Field>
                                <Field label="Berlaku sampai">
                                    {formatDateTime(session.expiresAt)}
                                </Field>
                                <Field label="Status">
                                    {sessionBlocked ? (
                                        <BlockedBadge label="Diblokir" />
                                    ) : (
                                        'Aktif'
                                    )}
                                </Field>
                                {sessionBlocked && session.blockReason && (
                                    <Field label="Alasan">
                                        {session.blockReason}
                                    </Field>
                                )}
                            </dl>
                            <div className="border-t border-border px-4 py-3">
                                <p className="mb-2 text-xs text-muted-foreground">
                                    Profil di sesi ini (
                                    {session.profiles.length} dari{' '}
                                    {session.profilesCreated} yang pernah
                                    dibuat). Sesi adalah satu browser, bukan
                                    bukti satu orang.
                                </p>
                                <ul className="space-y-1.5">
                                    {session.profiles.map((p) => (
                                        <li
                                            key={p.id}
                                            className="flex items-center gap-2 text-sm"
                                        >
                                            <GuestAvatar
                                                name={p.displayName}
                                                avatar={p.avatar}
                                                className="size-6 text-[10px]"
                                            />
                                            {p.isCurrent ? (
                                                <span className="truncate font-medium">
                                                    {p.displayName} (profil ini)
                                                </span>
                                            ) : (
                                                <Link
                                                    href={show(p.id)}
                                                    className="truncate underline-offset-4 hover:underline"
                                                >
                                                    {p.displayName}
                                                </Link>
                                            )}
                                            {p.blocked && <BlockedBadge />}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            <div className="border-t border-border px-4 py-3">
                                {sessionBlocked ? (
                                    <ConfirmAction
                                        trigger={
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="w-full"
                                            >
                                                <LockOpen />
                                                Buka blokir sesi
                                            </Button>
                                        }
                                        title="Buka blokir sesi browser?"
                                        description={
                                            <p>
                                                {session.profiles.length} profil
                                                di sesi ini bisa dipakai lagi
                                                (kecuali profil yang diblokir
                                                sendiri).
                                            </p>
                                        }
                                        confirmLabel="Buka blokir sesi"
                                        action={unblockSession(session.id)}
                                    />
                                ) : (
                                    <ConfirmAction
                                        trigger={
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="w-full text-destructive"
                                            >
                                                <Ban />
                                                Blokir sesi browser
                                            </Button>
                                        }
                                        title="Blokir seluruh sesi browser?"
                                        description={
                                            <>
                                                <p>
                                                    Dampak:{' '}
                                                    <strong className="text-foreground">
                                                        {
                                                            session.profiles
                                                                .length
                                                        }{' '}
                                                        profil
                                                    </strong>{' '}
                                                    di sesi ini tidak bisa
                                                    dipakai, dan browser
                                                    tersebut tidak bisa membuat
                                                    profil baru dengan sesi ini.
                                                </p>
                                                <ul className="list-disc pl-5">
                                                    {session.profiles.map(
                                                        (p) => (
                                                            <li key={p.id}>
                                                                {p.displayName}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                                <p>
                                                    Tidak ada data yang dihapus.
                                                    Tamu yang menghapus cookie
                                                    tetap bisa mendapat sesi
                                                    baru; blokir bukan
                                                    identifikasi perangkat.
                                                </p>
                                            </>
                                        }
                                        confirmLabel="Blokir sesi"
                                        destructive
                                        withReason
                                        action={blockSession(session.id)}
                                    />
                                )}
                            </div>
                        </Section>

                        <Section title="Segera hadir">
                            <ul className="divide-y divide-border">
                                {UPCOMING.map((u) => (
                                    <li
                                        key={u.title}
                                        className="flex items-center gap-3 px-4 py-2.5 text-sm text-muted-foreground"
                                    >
                                        <u.icon
                                            className="size-4 shrink-0"
                                            aria-hidden="true"
                                        />
                                        <span className="flex-1">
                                            {u.title}
                                        </span>
                                        <span className="text-xs">
                                            {u.phase}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Section>
                    </div>
                </div>
            </div>
        </>
    );
}
