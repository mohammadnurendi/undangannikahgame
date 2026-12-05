import { expect, test } from '@playwright/test';

// Initial download budget (CLAUDE.md): ≤1.5 MB until the title screen is usable.
// Body bytes as sent by the dev server (no gzip there, so this over-estimates production transfer).
const GAME = process.env.GAME_URL ?? 'http://127.0.0.1:8000/';
const BUDGET = 1_500_000;

test('unduhan awal game tetap ≤ 1,5 MB', async ({ page }) => {
    const pending: Promise<void>[] = [];
    const totals = { local: 0, external: 0, requests: 0 };
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    page.on('requestfinished', (request) => {
        pending.push(
            request.sizes().then((sizes) => {
                const external = !request.url().startsWith(new URL(GAME).origin);
                totals[external ? 'external' : 'local'] += sizes.responseBodySize;
                totals.requests += 1;
            }),
        );
    });

    await page.goto(GAME);
    await page.waitForLoadState('networkidle');
    await page.click('#film-skip');
    await expect(page.locator('#welcome-screen')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await Promise.all(pending);

    console.log(`game-size: local=${totals.local} external=${totals.external} total=${totals.local + totals.external} requests=${totals.requests}`);
    expect(totals.local + totals.external).toBeLessThanOrEqual(BUDGET);
    // The recorder (Pos Ucapan) and Pos Amplop are lazy-loaded only when their station opens.
    expect(urls.filter((url) => url.includes('kenangan') || url.includes('amplop'))).toEqual([]);
});
