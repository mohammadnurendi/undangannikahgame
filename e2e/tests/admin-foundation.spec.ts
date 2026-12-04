import { expect, test } from '@playwright/test';
import { freshTotp } from './totp';

// Runs against the local Docker app with an account created by `php artisan admin:create`.
// Requires E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD (one-time) and E2E_ADMIN_NEW_PASSWORD; skipped otherwise.
const email = process.env.E2E_ADMIN_EMAIL;
const tempPassword = process.env.E2E_ADMIN_PASSWORD;
const newPassword = process.env.E2E_ADMIN_NEW_PASSWORD;
const usedCodes = new Set<string>();

test.describe.configure({ mode: 'serial' });
test.skip(!email || !tempPassword || !newPassword, 'admin credentials for local E2E not provided');

test('first login: forced password change, mandatory 2FA enrolment, then real dashboard', async ({ page }, info) => {
    const shot = (name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png`, fullPage: true });

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Masuk ke dashboard' })).toBeVisible();
    await expect(page.getByLabel('Remember me')).toHaveCount(0);
    await shot('01-login');

    await page.getByLabel('Email').fill(email!);
    await page.getByLabel('Kata sandi', { exact: true }).fill(tempPassword!);
    await page.getByRole('button', { name: 'Masuk' }).click();

    // Every dashboard page is locked until the password is replaced and 2FA is on.
    await expect(page).toHaveURL(/\/admin\/settings\/security$/);
    await expect(page.getByText('Ganti kata sandi sementara terlebih dahulu.')).toBeVisible();
    await shot('02-forced-password-change');

    await page.getByLabel('Kata sandi saat ini').fill(tempPassword!);
    await page.getByLabel('Kata sandi baru', { exact: true }).fill(newPassword!);
    await page.getByLabel('Ulangi kata sandi baru').fill(newPassword!);
    await page.getByRole('button', { name: 'Simpan kata sandi' }).click();
    await expect(page.getByText('Aktifkan autentikasi dua faktor untuk membuka dashboard.')).toBeVisible();

    await page.goto('/admin/audit-log');
    await expect(page).toHaveURL(/\/admin\/settings\/security$/);

    await page.getByRole('button', { name: 'Siapkan 2FA' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
    await shot('03-2fa-qr');

    const { secretKey } = await (await page.request.get('/admin/user/two-factor-secret-key', { headers: { Accept: 'application/json' } })).json();
    await page.getByRole('dialog').getByRole('button', { name: 'Lanjut' }).click();
    await page.keyboard.type(await freshTotp(secretKey, usedCodes));
    await page.getByRole('dialog').getByRole('button', { name: 'Konfirmasi' }).click();
    // On success the modal closes itself and the page shows 2FA as active.
    await expect(page.getByText('2FA aktif.')).toBeVisible();
    await expect(page.getByText('Aktifkan autentikasi dua faktor untuk membuka dashboard.')).toHaveCount(0);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByText('Admin dengan 2FA')).toBeVisible();
    await shot('04-overview');

    await page.goto('/admin/audit-log');
    await expect(page.getByRole('cell', { name: /2FA diaktifkan/ }).first()).toBeVisible();
    await shot('05-audit-log');

    // Dark mode is a persisted preference.
    await page.goto('/admin/settings/appearance');
    await page.getByRole('radio', { name: 'Gelap' }).or(page.getByRole('button', { name: 'Gelap' })).first().click();
    await page.goto('/admin');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await shot('06-overview-dark');

    // Sign out, then sign in again: password + a fresh TOTP code are both required.
    await page.goto('/admin/settings/appearance');
    await page.getByRole('radio', { name: 'Terang' }).or(page.getByRole('button', { name: 'Terang' })).first().click();
    await page.request.post('/admin/logout', { headers: { 'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')!.value) } });
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(email!);
    await page.getByLabel('Kata sandi', { exact: true }).fill(newPassword!);
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page).toHaveURL(/two-factor-challenge$/);
    await shot('07-2fa-challenge');
    await page.keyboard.type(await freshTotp(secretKey, usedCodes));
    await page.getByRole('button', { name: 'Lanjut' }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();

    // Phone width: sidebar collapses into a drawer.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await shot('08-overview-390');
    await page.getByRole('button', { name: /Toggle Sidebar/i }).first().click();
    await expect(page.getByText('Pengaturan Game')).toBeVisible();
    await page.waitForTimeout(500); // let the drawer finish sliding in before the screenshot
    await page.screenshot({ path: `artifacts/${info.project.name}-09-sidebar-drawer-390.png` });
});
