import { expect, test } from '@playwright/test';

// Phase 0 baseline made permanent: the unmodified game must keep working at every size.
const GAME = 'http://127.0.0.1:8765/';

test('film → judul → sambutan → game → pos berurutan → RSVP lokal → refresh', async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
    const shot = (name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });

    await page.goto(GAME);
    await expect(page.locator('#film-screen')).toBeVisible();
    await page.waitForTimeout(3000);
    await shot('01-film');

    await page.click('#film-skip');
    await expect(page.locator('#welcome-screen')).toBeVisible();
    await shot('02-title');

    await page.click('#start-button');
    await expect(page.locator('#guest-name-error')).toHaveText('Isi namamu agar kami bisa menyambutmu.');

    await page.fill('#guest-name', 'Tamu Uji');
    await page.click('#start-button');
    await expect(page.locator('#intro-scene')).toBeVisible();
    await page.click('#intro-skip');
    const enter = page.locator('#intro-enter');
    if (await enter.isVisible()) await enter.click();
    await page.waitForTimeout(2500);
    await shot('03-game');

    // Sequential guard: choosing a locked station redirects to the first unfinished one.
    await page.locator('#journey-menu [data-station="event"]').click({ force: true });
    await expect(page.locator('#toast')).toContainText('Selesaikan Pos 01 · Buku Tamu dulu, ya.');
    await expect(page.locator('#station-dialog')).toHaveAttribute('open', '', { timeout: 15_000 });
    await expect(page.locator('#dialog-title')).toHaveText('Konfirmasi kehadiran');

    await page.selectOption('#station-dialog select[name="status"]', 'hadir');
    await page.selectOption('#station-dialog select[name="guestCount"]', '2');
    await page.click('#station-dialog button[type="submit"]');
    await expect(page.locator('#station-dialog .notice[role="status"]')).toHaveText('Tersimpan di perangkat ini. Belum dikirim ke mempelai.');
    await shot('04-rsvp-saved');
    await page.click('#dialog-close');
    await expect(page.locator('#progress-label')).toHaveText('1/6');

    await page.reload();
    await expect(page.locator('#film-screen')).toBeVisible();
    await expect(page.locator('#progress-label')).toHaveText('1/6');
    await page.click('#film-skip');
    await expect(page.locator('#guest-name')).toHaveValue('Tamu Uji');

    expect(errors).toEqual([]);
});
