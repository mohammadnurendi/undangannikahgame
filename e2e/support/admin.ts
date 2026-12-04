import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { freshTotp } from '../tests/totp';

// Local development only: drives the real Artisan commands inside the Docker app container.
const repoRoot = resolve(import.meta.dirname, '../..');

export function artisan(...args: string[]): string {
    // Output may contain a one-time password: callers parse it and never print it.
    return execFileSync('docker', ['compose', 'exec', '-T', 'app', 'php', 'artisan', ...args], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Creates the account, or resets an existing one, and returns its one-time password (never logged). */
export function issueOneTimePassword(email: string, name: string): string {
    let out: string;
    try {
        out = artisan('admin:create', email, `--name=${name}`, '--role=developer', '--with-password');
    } catch {
        artisan('admin:reset-2fa', email, '--force');
        out = artisan('admin:reset-password', email, '--force');
    }
    const match = out.match(/sekali\): (\S+)/);
    if (!match) {
        throw new Error('Could not obtain a one-time password from Artisan (output withheld).');
    }

    return match[1];
}

/** Local-only test account login (APP_ENV=local, WEDDING_DEV_LOGIN=true, account created with admin:create). */
export async function devLogin(page: Page): Promise<void> {
    await page.goto('/admin/login');
    await page.getByRole('button', { name: /Masuk sebagai akun testing/ }).click();
    await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
}

/** Real first login: forced password change + TOTP enrolment. Returns the TOTP secret for re-login. */
export async function firstLogin(page: Page, email: string, oneTime: string, newPassword: string, used: Set<string>): Promise<string> {
    await page.goto('/admin/login');
    await page.getByText('Masuk dengan kata sandi + 2FA (cadangan)').click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Kata sandi', { exact: true }).fill(oneTime);
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/settings\/security$/);

    await page.getByLabel('Kata sandi saat ini').fill(oneTime);
    await page.getByLabel('Kata sandi baru', { exact: true }).fill(newPassword);
    await page.getByLabel('Ulangi kata sandi baru').fill(newPassword);
    await page.getByRole('button', { name: 'Simpan kata sandi' }).click();
    await expect(page.getByText('Aktifkan autentikasi dua faktor untuk membuka dashboard.')).toBeVisible();

    await page.getByRole('button', { name: 'Siapkan 2FA' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const { secretKey } = await (await page.request.get('/admin/user/two-factor-secret-key', { headers: { Accept: 'application/json' } })).json();
    await page.getByRole('dialog').getByRole('button', { name: 'Lanjut' }).click();
    await page.keyboard.type(await freshTotp(secretKey, used));
    // Wait for the server's answer; then the mandatory-step banner must be gone.
    await Promise.all([
        page.waitForResponse((r) => r.url().endsWith('/admin/user/confirmed-two-factor-authentication') && r.request().method() === 'POST'),
        page.getByRole('dialog').getByRole('button', { name: 'Konfirmasi' }).click(),
    ]);
    await expect(page.getByText(/2FA aktif\. Untuk mengganti perangkat/)).toBeVisible();
    await expect(page.getByText('Langkah keamanan wajib')).toHaveCount(0);

    return secretKey;
}
