import {
    CircleAlert,
    CircleCheck,
    CircleDashed,
    CircleSlash,
    CircleX,
    Clock,
    EyeOff,
    FlaskConical,
    Undo2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type GiftStatus =
    | 'pending'
    | 'paid'
    | 'failed'
    | 'expired'
    | 'refunded'
    | 'rejected'
    | 'reversed';
export type GiftSource = 'gateway' | 'manual' | 'cash';

export const GIFT_STATUS_LABELS: Record<GiftStatus, string> = {
    pending: 'Menunggu',
    paid: 'Diterima',
    failed: 'Gagal',
    expired: 'Kedaluwarsa',
    refunded: 'Dikembalikan',
    rejected: 'Ditolak',
    reversed: 'Dibatalkan (koreksi)',
};

export const GIFT_SOURCE_LABELS: Record<GiftSource, string> = {
    gateway: 'QRIS online',
    manual: 'Transfer bank',
    cash: 'Amplop tunai',
};

const rupiah = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
});

export function formatRupiah(value: number | null | undefined): string {
    return value === null || value === undefined
        ? 'Tidak diketahui'
        : rupiah.format(value);
}

const base =
    'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap';

// Icon + text: status is never conveyed by colour alone.
const STYLES: Record<GiftStatus, { icon: typeof Clock; className: string }> = {
    pending: {
        icon: Clock,
        className:
            'border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    },
    paid: {
        icon: CircleCheck,
        className:
            'border-emerald-600/25 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300',
    },
    failed: {
        icon: CircleX,
        className: 'border-border bg-muted text-muted-foreground',
    },
    expired: {
        icon: CircleDashed,
        className: 'border-border bg-muted text-muted-foreground',
    },
    refunded: {
        icon: Undo2,
        className: 'border-border bg-muted text-muted-foreground',
    },
    rejected: {
        icon: CircleSlash,
        className:
            'border-red-600/30 bg-red-600/10 text-red-700 dark:text-red-300',
    },
    reversed: {
        icon: Undo2,
        className: 'border-border bg-muted text-muted-foreground line-through',
    },
};

export function GiftStatusBadge({ status }: { status: GiftStatus }) {
    const { icon: Icon, className } = STYLES[status];

    return (
        <span className={cn(base, className)}>
            <Icon className="size-3" aria-hidden="true" />
            {GIFT_STATUS_LABELS[status]}
        </span>
    );
}

export function TestMoneyBadge() {
    return (
        <span
            className={cn(
                base,
                'border-violet-600/30 bg-violet-600/10 text-violet-800 dark:text-violet-300',
            )}
            title="Mode uji (simulasi/sandbox): bukan uang sungguhan"
        >
            <FlaskConical className="size-3" aria-hidden="true" />
            UANG UJI
        </span>
    );
}

export function ReviewBadge() {
    return (
        <span
            className={cn(
                base,
                'border-amber-600/40 bg-amber-500/15 text-amber-900 dark:text-amber-200',
            )}
        >
            <CircleAlert className="size-3" aria-hidden="true" />
            Perlu ditinjau
        </span>
    );
}

export function AnonymousBadge() {
    return (
        <span className={cn(base, 'border-border text-muted-foreground')}>
            <EyeOff className="size-3" aria-hidden="true" />
            Anonim
        </span>
    );
}
