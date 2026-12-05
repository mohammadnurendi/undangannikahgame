/** Timestamps are stored in UTC; people read them in Asia/Jakarta (WIB). */
const TZ = 'Asia/Jakarta';

const dateTime = new Intl.DateTimeFormat('id-ID', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
});
const dateTimeSeconds = new Intl.DateTimeFormat('id-ID', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
});
const dateOnly = new Intl.DateTimeFormat('id-ID', {
    timeZone: TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});
const dayMonth = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
});

export function formatDateTime(
    iso: string | null | undefined,
    withSeconds = false,
): string {
    if (!iso) {
        return '—';
    }

    return `${(withSeconds ? dateTimeSeconds : dateTime).format(new Date(iso))} WIB`;
}

export function formatDate(iso: string | null | undefined): string {
    return iso ? dateOnly.format(new Date(iso)) : '—';
}

/** "2026-12-04" (already a Jakarta calendar day) → "4 Des". */
export function formatDay(day: string): string {
    return dayMonth.format(new Date(`${day}T00:00:00Z`));
}

export const numberFormat = new Intl.NumberFormat('id-ID');

export function percent(part: number, whole: number): string {
    return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';
}

/** Same IDs and order as the game's stations (js/data/stations.js) and App\Guest\GameProgress. */
export const STATIONS: Array<{ id: string; title: string }> = [
    { id: 'rsvp', title: 'Buku Tamu' },
    { id: 'gallery', title: 'Galeri' },
    { id: 'event', title: 'Acara' },
    { id: 'gift', title: 'Amplop' },
    { id: 'wishes', title: 'Ucapan' },
    { id: 'couple', title: 'Pelaminan' },
];

const ACTION_LABELS: Record<string, string> = {
    'admin.login': 'Admin masuk',
    'admin.logout': 'Admin keluar',
    'admin.login_failed': 'Percobaan masuk gagal',
    'admin.login_throttled': 'Percobaan masuk dibatasi',
    'admin.2fa_throttled': 'Percobaan kode 2FA dibatasi',
    'admin.session_expired': 'Sesi admin berakhir',
    'admin.sessions_revoked': 'Semua sesi diakhiri',
    'admin.password_changed': 'Kata sandi diganti',
    'admin.password_reset': 'Kata sandi direset (CLI)',
    'admin.profile_updated': 'Profil admin diubah',
    'admin.account_created': 'Akun admin dibuat (CLI)',
    'admin.2fa_setup_started': 'Penyiapan 2FA dimulai',
    'admin.2fa_enabled': '2FA diaktifkan',
    'admin.2fa_failed': 'Kode 2FA salah',
    'admin.2fa_reset': '2FA direset (CLI)',
    'admin.recovery_codes_generated': 'Kode pemulihan dibuat',
    'admin.recovery_code_used': 'Kode pemulihan dipakai',
    'admin.google_linked': 'Akun Google ditautkan',
    'admin.google_unlinked': 'Tautan Google dilepas (CLI)',
    'admin.google_login_rejected': 'Login Google ditolak (tidak terdaftar)',
    'admin.google_email_unverified':
        'Login Google ditolak (email belum terverifikasi)',
    'admin.google_invalid_state': 'Login Google ditolak (state tidak valid)',
    'admin.google_cancelled': 'Login Google dibatalkan',
    'admin.google_error': 'Login Google gagal (Google tidak terhubung)',
    'admin.reauthenticated': 'Konfirmasi ulang berhasil',
    'admin.reauth_failed': 'Konfirmasi ulang ditolak',
    'admin.dev_login': 'Login akun testing lokal',
    'admin.profile_blocked': 'Profil tamu diblokir',
    'admin.profile_unblocked': 'Blokir profil dibuka',
    'admin.session_blocked': 'Sesi browser diblokir',
    'admin.session_unblocked': 'Blokir sesi dibuka',
    'admin.rsvp_updated': 'RSVP diubah admin',
    'admin.settings_updated': 'Pengaturan diubah',
    'admin.export': 'Data diekspor',
    'guest.profile_created': 'Profil tamu dibuat',
    'guest.profile_updated': 'Profil tamu diubah',
    'guest.rsvp_saved': 'RSVP dikirim tamu',
    'guest.game_completed': 'Tamu menyelesaikan perjalanan',
    'guest.memory_submitted': 'Kenangan dikirim tamu',
    'admin.memory_downloaded': 'Kenangan diunduh admin',
    'admin.memory_flagged': 'Tanda moderasi kenangan diubah',
    'admin.memory_export_requested': 'ZIP kenangan diminta',
    'admin.memory_export_ready': 'ZIP kenangan selesai dibuat',
    'admin.memory_export_downloaded': 'ZIP kenangan diunduh',
    'system.memories_deleted': 'Kenangan dihapus atas permintaan (CLI)',
    'guest.game_replayed': 'Tamu main ulang dari awal',
    'system.database_backup': 'Backup database',
    'system.demo_data_generated': 'Data demo dibuat',
    'system.demo_data_cleared': 'Data demo dihapus',
};

export function actionLabel(action: string): string {
    return ACTION_LABELS[action] ?? action;
}

export const ACTOR_LABELS: Record<string, string> = {
    admin: 'Admin',
    guest: 'Tamu',
    system: 'Sistem',
};

export const MEMORY_KINDS = {
    text: { title: 'Ucapan', noun: 'ucapan' },
    audio: { title: 'Voice Note', noun: 'voice note' },
    video: { title: 'Video', noun: 'video' },
} as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;

export function formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024 * 1024) {
        return `${(bytes / 1024 / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 2 })} GB`;
    }
    if (bytes >= 1024 * 1024) {
        return `${(bytes / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;
    }

    return `${Math.max(1, Math.round(bytes / 1000)).toLocaleString('id-ID')} KB`;
}

export function formatSeconds(ms: number | null): string {
    return ms === null
        ? '—'
        : `${(ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} dtk`;
}
