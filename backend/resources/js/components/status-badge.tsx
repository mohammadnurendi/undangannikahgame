import {
    Ban,
    CircleCheck,
    CircleHelp,
    CircleMinus,
    CircleX,
    FlaskConical,
    Users,
} from 'lucide-react';
import type { RsvpStatus } from '@/lib/labels';
import { RSVP_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const base =
    'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap';

// Icon + text: status is never conveyed by colour alone.
const RSVP_STYLES: Record<
    RsvpStatus,
    { icon: typeof CircleCheck; className: string }
> = {
    attending: {
        icon: CircleCheck,
        className:
            'border-emerald-600/25 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300',
    },
    not_attending: {
        icon: CircleX,
        className: 'border-border bg-muted text-muted-foreground',
    },
    undecided: {
        icon: CircleHelp,
        className:
            'border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    },
};

export function RsvpBadge({ status }: { status: RsvpStatus | null }) {
    if (status === null) {
        return (
            <span
                className={cn(
                    base,
                    'border-dashed border-border text-muted-foreground',
                )}
            >
                <CircleMinus className="size-3" aria-hidden="true" />
                Belum RSVP
            </span>
        );
    }
    const { icon: Icon, className } = RSVP_STYLES[status];

    return (
        <span className={cn(base, className)}>
            <Icon className="size-3" aria-hidden="true" />
            {RSVP_LABELS[status]}
        </span>
    );
}

export function BlockedBadge({ label = 'Diblokir' }: { label?: string }) {
    return (
        <span
            className={cn(
                base,
                'border-red-600/30 bg-red-600/10 text-red-700 dark:text-red-300',
            )}
        >
            <Ban className="size-3" aria-hidden="true" />
            {label}
        </span>
    );
}

export function DemoBadge() {
    return (
        <span
            className={cn(
                base,
                'border-sky-600/30 bg-sky-600/10 text-sky-800 dark:text-sky-300',
            )}
            title="Data simulasi pengembangan"
        >
            <FlaskConical className="size-3" aria-hidden="true" />
            DEMO
        </span>
    );
}

export function DuplicateBadge() {
    return (
        <span
            className={cn(base, 'border-border text-muted-foreground')}
            title="Nama sama ditemukan di sesi browser lain. Bukan bukti orang yang sama."
        >
            <Users className="size-3" aria-hidden="true" />
            Nama sama
        </span>
    );
}
