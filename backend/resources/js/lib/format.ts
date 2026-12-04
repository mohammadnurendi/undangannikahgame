/** Timestamps are stored in UTC; people read them in Asia/Jakarta (WIB). */
const dateTime = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
});

export function formatDateTime(iso: string): string {
    return `${dateTime.format(new Date(iso))} WIB`;
}

export const numberFormat = new Intl.NumberFormat('id-ID');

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
    'guest.profile_created': 'Profil tamu dibuat',
    'system.database_backup': 'Backup database',
};

export function actionLabel(action: string): string {
    return ACTION_LABELS[action] ?? action;
}

export const ACTOR_LABELS: Record<string, string> = {
    admin: 'Admin',
    guest: 'Tamu',
    system: 'Sistem',
};
