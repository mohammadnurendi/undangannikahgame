import { expect, test } from '@playwright/test';
import { firstLogin, issueOneTimePassword } from '../support/admin';
import { freshTotp } from './totp';

// First-login security flow against the local Docker app, with a throwaway account bootstrapped by Artisan.
// Screens that show a TOTP secret or QR code are never captured.
const email = 'e2e-first-login@example.test';
const usedCodes = new Set<string>();

test.describe.configure({ mode: 'serial' });

test('first login: forced password change, mandatory 2FA enrolment, re-login with TOTP', async ({ page }, info) => {
    const shot = (name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png`, fullPage: true });
    const oneTime = issueOneTimePassword(email, 'Uji Login Pertama');
    const newPassword = `${crypto.randomUUID()}-Aa1`;

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Masuk ke dashboard' })).toBeVisible();
    await expect(page.getByLabel('Remember me')).toHaveCount(0);
    await shot('01-login');

    const secret = await firstLogin(page, email, oneTime, newPassword, usedCodes);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();

    await page.request.post('/admin/logout', { headers: { 'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')!.value) } });
    await page.goto('/admin/login');
    await page.getByText('Masuk dengan kata sandi + 2FA (cadangan)').click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Kata sandi', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/two-factor-challenge$/);
    await shot('02-2fa-challenge');
    await page.keyboard.type(await freshTotp(secret, usedCodes));
    await page.getByRole('button', { name: 'Lanjut' }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
});
