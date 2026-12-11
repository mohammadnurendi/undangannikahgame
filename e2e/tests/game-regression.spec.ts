import { expect, test } from '@playwright/test';
import { skipFilm, skipIntroIfShown, submitGuestForm, watchErrors } from '../support/game';

// The original game must keep working at every size, now backed by the real Laravel API (same origin).
test('film → judul → profil server → sambutan → game → pos berurutan → RSVP → refresh', async ({ page }, info) => {
    const errors = watchErrors(page);
    const shot = (name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });

    await page.goto('/');
    await expect(page.locator('#film-screen')).toBeVisible();
    await page.click('#open-invitation');
    await page.waitForTimeout(3000);
    await shot('01-film');

    await skipFilm(page);
    await expect(page.locator('#welcome-form')).toBeVisible();
    await page.waitForTimeout(1200); // title card entrance animation
    await shot('02-title');

    await page.click('#start-button');
    await expect(page.locator('#guest-name-error')).toHaveText('Isi namamu agar kami bisa menyambutmu.');

    await page.fill('#guest-name', `Uji E2E Regresi ${info.project.name}`);
    await submitGuestForm(page);

    await skipIntroIfShown(page);
    await page.waitForTimeout(2500);
    await shot('03-game');

    // Original controls still work: keyboard walking moves the journey marker, sound toggle flips.
    const marker = page.locator('#journey-menu .journey-marker');
    const before = await marker.evaluate((el) => parseFloat((el as HTMLElement).style.left));
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1200);
    await page.keyboard.up('ArrowRight');
    expect(await marker.evaluate((el) => parseFloat((el as HTMLElement).style.left))).toBeGreaterThan(before);
    const sound = page.locator('.game-hud .js-sound-toggle');
    const pressed = await sound.getAttribute('aria-pressed');
    await sound.click();
    await expect(sound).not.toHaveAttribute('aria-pressed', pressed ?? '');
    await sound.click();

    // Sequential guard: choosing a locked station redirects to the first unfinished one.
    // DOM click: the route bar is hidden on phone portrait by design (progress lives in the HUD).
    await page.locator('#journey-menu [data-station="event"]').evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('#toast')).toContainText('Selesaikan Pos 01 · Buku Tamu dulu, ya.');
    await expect(page.locator('#station-dialog')).toHaveAttribute('open', '', { timeout: 15_000 });
    await expect(page.locator('#dialog-title')).toHaveText('Konfirmasi kehadiran');

    await page.selectOption('#station-dialog select[name="status"]', 'attending');
    await page.selectOption('#station-dialog select[name="partySize"]', '2');
    await page.click('#station-dialog button[type="submit"]');
    await expect(page.locator('#station-dialog .notice[role="status"]')).toHaveText('Konfirmasi kehadiran terkirim ke mempelai. Hatur nuhun!');
    await expect(page.locator('#station-dialog .notice[role="status"]')).toBeInViewport();
    await shot('04-rsvp-saved');
    await page.click('#dialog-close');
    await expect(page.locator('#progress-label')).toHaveText('1/6');
    await expect(page.locator('#sync-status')).toHaveText('Progres tersimpan');

    // Returning guest: the server remembers the profile and its progress; the greeting is not forced again.
    await page.reload();
    await expect(page.locator('#film-screen')).toBeVisible();
    await page.click('#open-invitation');
    await skipFilm(page);
    await expect(page.locator('#profile-picker')).toBeVisible();
    await expect(page.locator('.profile-option')).toHaveCount(1);
    await expect(page.locator('.profile-progress')).toHaveText('1/6 pos');
    await page.waitForTimeout(1200);
    await shot('05-returning');
    await page.click('#continue-button');
    await expect(page.locator('#intro-scene')).toBeHidden();
    await expect(page.locator('#progress-label')).toHaveText('1/6');

    expect(errors).toEqual([]);
});
