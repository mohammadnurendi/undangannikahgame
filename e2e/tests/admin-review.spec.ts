import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { artisan, devLogin } from '../support/admin';
import { cleanupE2eGuests } from '../support/game';

// Visual review of every Phase 2 page: 5 viewports x light/dark, real data (empty DB, then 2,000 demo profiles).
// Fails on unintended horizontal page overflow. Screenshots hold only simulated demo data.
const VIEWPORTS = [
    { name: '1440x900', width: 1440, height: 900 },
    { name: '1366x768', width: 1366, height: 768 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '390x844', width: 390, height: 844 },
    { name: '360x640', width: 360, height: 640 },
];
test.describe.configure({ mode: 'serial' });

async function noHorizontalOverflow(page: Page, label: string) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${label}: page scrolls horizontally by ${overflow}px`).toBeLessThanOrEqual(0);
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
    await page.context().addCookies([{ name: 'appearance', value: theme, url: page.url() }]);
    await page.evaluate((t) => localStorage.setItem('appearance', t), theme);
}

test('dashboard pages at every size, light and dark', async ({ page }) => {
    test.setTimeout(15 * 60_000);
    artisan('wedding:demo-data', '--clear');
    cleanupE2eGuests(); // game tests in the same run leave "Uji E2E" guests until teardown
    // Local test account (no TOTP); see docs/wedding/LOCAL_DEV.md.
    await devLogin(page);

    // Empty database states (no guests yet).
    for (const path of ['/admin', '/admin/guests', '/admin/rsvps']) {
        await page.goto(path);
        await page.screenshot({ path: `artifacts/review/empty-1366-${path.split('/').pop() || 'overview'}.png`, fullPage: true });
    }
    await expect(page.getByText('Belum ada RSVP')).toBeVisible();

    artisan('wedding:demo-data', '--profiles=2000');
    await page.goto('/admin/guests?rsvp=attending&source=demo&sort=name');
    const detailUrl = await page.locator('table a[href*="/admin/guests/"]').first().getAttribute('href');
    expect(detailUrl).toBeTruthy();

    const pages: Array<[string, string]> = [
        ['overview', '/admin'],
        ['data-tamu', '/admin/guests'],
        ['detail-tamu', detailUrl!],
        ['rsvp', '/admin/rsvps'],
        ['pengaturan', '/admin/wedding-settings'],
        ['audit-log', '/admin/audit-log'],
        ['laporan', '/admin/reports'],
        ['keamanan', '/admin/settings/security'],
        ['ucapan', '/admin/memories/text'],
        ['voice-note', '/admin/memories/audio'],
        ['video', '/admin/memories/video'],
        ['wedding-gift', '/admin/gifts'],
        ['riwayat-transaksi', '/admin/gift-events'],
        ['pencairan-dana', '/admin/payouts'],
        ['konten-game', '/admin/content/game'],
        ['konten-galeri', '/admin/content/gallery'],
    ];

    for (const theme of ['light', 'dark'] as const) {
        await setTheme(page, theme);
        for (const vp of VIEWPORTS) {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            for (const [name, path] of pages) {
                await page.goto(path);
                await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
                if (theme === 'dark') {
                    await expect(page.locator('html')).toHaveClass(/dark/);
                }
                await noHorizontalOverflow(page, `${name} ${vp.name} ${theme}`);
                await page.screenshot({ path: `artifacts/review/${vp.name}-${theme}-${name}.png`, fullPage: true });
            }
        }
    }

    // Mobile navigation drawer.
    await setTheme(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin');
    await page.getByRole('button', { name: /Toggle Sidebar/i }).first().click();
    await expect(page.getByRole('link', { name: 'Data Tamu' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'artifacts/review/390x844-light-drawer.png' });
});

test('login page at every size and theme (signed out)', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: process.env.ADMIN_BASE_URL ?? 'http://127.0.0.1:8000' });
    const page = await context.newPage();
    for (const theme of ['light', 'dark'] as const) {
        await page.goto('/admin/login');
        await setTheme(page, theme);
        for (const vp of VIEWPORTS) {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            await page.goto('/admin/login');
            await noHorizontalOverflow(page, `login ${vp.name} ${theme}`);
            await expect(page.getByText(/Login Google belum dikonfigurasi|Masuk dengan Google/).first()).toBeVisible();
            await page.screenshot({ path: `artifacts/review/${vp.name}-${theme}-login.png`, fullPage: true });
        }
    }
    await context.close();
});
