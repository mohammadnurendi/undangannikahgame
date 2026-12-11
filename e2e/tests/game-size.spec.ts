import { expect, test } from '@playwright/test';
import { skipFilm } from '../support/game';

// Initial download budget (CLAUDE.md): ≤1.5 MB until the title screen is usable.
// Body bytes as sent by the dev server (no gzip there, so this over-estimates production transfer).
const GAME = process.env.GAME_URL ?? 'http://127.0.0.1:8000/';
const BUDGET = 1_500_000;

test('unduhan awal game tetap ≤ 1,5 MB', async ({ page }) => {
    const pending: Promise<void>[] = [];
    const totals = { local: 0, external: 0, music: 0, requests: 0 };
    const urls: string[] = [];
    page.on('request', (request) => urls.push(request.url()));
    page.on('requestfinished', (request) => {
        pending.push(
            request.sizes().then((sizes) => {
                const external = !request.url().startsWith(new URL(GAME).origin);
                // Musik 1 streams from page open by owner decision (ADR-058); counted apart, everything else stays ≤ budget.
                if (request.resourceType() === 'media') totals.music += sizes.responseBodySize;
                else totals[external ? 'external' : 'local'] += sizes.responseBodySize;
                totals.requests += 1;
            }),
        );
    });

    await page.goto(GAME);
    await page.waitForLoadState('networkidle');
    await skipFilm(page);
    await expect(page.locator('#welcome-screen')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await Promise.all(pending);

    console.log(`game-size: local=${totals.local} external=${totals.external} total=${totals.local + totals.external} music=${totals.music} requests=${totals.requests}`);
    expect(totals.local + totals.external).toBeLessThanOrEqual(BUDGET);
    expect(totals.music, 'only Musik 1 (≤ 1 MB) before the game starts').toBeLessThanOrEqual(1_000_000);
    // The recorder (Pos Ucapan) and Pos Amplop are lazy-loaded only when their station opens.
    expect(urls.filter((url) => url.includes('kenangan') || url.includes('amplop'))).toEqual([]);
});
