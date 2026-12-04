export type RsvpStatus = 'attending' | 'not_attending' | 'undecided';

export const RSVP_LABELS: Record<RsvpStatus, string> = {
    attending: 'Hadir',
    not_attending: 'Tidak hadir',
    undecided: 'Belum memastikan',
};

export const AVATAR_LABELS: Record<string, string> = {
    male: 'Laki-laki',
    female: 'Perempuan',
};

export const PERIOD_LABELS: Record<string, string> = {
    '7d': '7 hari',
    '30d': '30 hari',
    '90d': '90 hari',
};

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    prev_page_url: string | null;
    next_page_url: string | null;
};
