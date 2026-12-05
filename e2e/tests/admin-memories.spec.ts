import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { artisan, devLogin } from '../support/admin';

// Wedding Memories dashboard with 2,000 demo profiles and synthetic media (tones + test patterns).
test.describe.configure({ mode: 'serial' });

test('kenangan di dashboard: putar lazy, tandai, unduh individual dan ZIP pilihan dengan konfirmasi', async ({ page }) => {
    test.setTimeout(5 * 60_000);
    artisan('wedding:demo-data', '--clear');
    artisan('wedding:demo-data', '--profiles=2000');
    await devLogin(page);

    // Lists load metadata only: no media request until "Putar".
    const mediaRequests: string[] = [];
    page.on('request', (r) => {
        if (r.url().includes('/admin/memories/item/')) mediaRequests.push(r.url());
    });
    await page.goto('/admin/memories/audio?source=demo&read=unread');
    await expect(page.getByRole('heading', { name: 'Voice Note', level: 1 })).toBeVisible();
    expect(mediaRequests).toEqual([]);
    await page.screenshot({ path: 'artifacts/admin-memories-voice-note.png', fullPage: true });

    const first = page.locator('ul[aria-label="Daftar voice note"] > li').first();
    const range = page.waitForResponse((r) => r.url().includes('/admin/memories/item/') && [200, 206].includes(r.status()));
    await first.getByRole('button', { name: /^Putar voice note/ }).click();
    const audio = first.locator('audio');
    await expect(audio).toBeVisible();
    expect((await range).headers()['cache-control']).toContain('no-store');
    await expect.poll(() => audio.evaluate((player: HTMLAudioElement) => player.currentTime)).toBeGreaterThan(0);
    await page.screenshot({ path: 'artifacts/admin-memories-voice-play.png' });

    // Favourite, then filter by it.
    const favorite = first.getByRole('button', { name: /^Favorit:/ });
    await favorite.click();
    await expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/admin/memories/audio?favorite=1&source=demo');
    await expect(page.locator('ul[aria-label="Daftar voice note"] > li').first()).toBeVisible();

    // Individual download: friendly name, real extension.
    const [single] = await Promise.all([page.waitForEvent('download'), page.locator('a', { hasText: 'Unduh' }).first().click()]);
    expect(single.suggestedFilename()).toMatch(/^VN_[A-Za-z0-9_]+_0001\.(webm|ogg|m4a)$/);

    // ZIP of selected items: needs a fresh confirmation first.
    await page.goto('/admin/memories/audio?source=demo');
    const items = page.locator('ul[aria-label="Daftar voice note"] > li input[type="checkbox"]');
    const priorDownloads = await page.locator('a[href^="/admin/exports/memories/zip/"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    const newDownloadSelector = 'a[href^="/admin/exports/memories/zip/"]' + priorDownloads.map((href) => `:not([href="${href}"])`).join('');
    await items.nth(0).check();
    await items.nth(1).check();
    await page.getByRole('button', { name: 'Unduh pilihan (ZIP)' }).click();
    // A fresh login starts a 15-minute confirmation window. If confirmation is required, wait for the form.
    const confirm = page.getByRole('button', { name: /Konfirmasi akun testing/ });
    const ready = page.getByRole('link', { name: /Unduh 2 berkas/ }).and(page.locator(newDownloadSelector));
    await expect(ready.or(confirm)).toBeVisible({ timeout: 60_000 });
    if (await confirm.isVisible()) {
        await confirm.click();
        await expect(page).toHaveURL(/\/admin\/memories\/audio/);
        await items.nth(0).check();
        await items.nth(1).check();
        await page.getByRole('button', { name: 'Unduh pilihan (ZIP)' }).click();
    }
    await expect(ready).toBeVisible({ timeout: 60_000 });
    await page.locator('#zip-title').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/admin-memories-bulk-download.png', fullPage: true });
    const [zip] = await Promise.all([page.waitForEvent('download'), ready.click()]);
    expect(zip.suggestedFilename()).toMatch(/^jalan-berdua_voice-note_\d{4}-\d{2}-\d{2}_\d{4}\.zip$/);
    const archive = await readFile(await zip.path());
    expect(archive.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(archive.includes('manifest.csv')).toBe(true);
    expect(archive.toString('latin1')).toMatch(/VN_[A-Za-z0-9_]+_0002\.webm/);

    await page.getByRole('button', { name: 'ZIP semua jenis sesuai filter' }).click();
    const mixedReady = page.getByRole('link', { name: /Unduh [\d.]+ kenangan/ }).and(page.locator(newDownloadSelector));
    await expect(mixedReady).toBeVisible({ timeout: 60_000 });
    const [mixedZip] = await Promise.all([page.waitForEvent('download'), mixedReady.click()]);
    expect(mixedZip.suggestedFilename()).toMatch(/^jalan-berdua_semua-kenangan_.*\.zip$/);
    const mixedArchive = await readFile(await mixedZip.path(), 'latin1');
    expect(mixedArchive).toContain('manifest.csv');
    expect(mixedArchive).toContain('ucapan.csv');
    expect(mixedArchive).toMatch(/VN_[A-Za-z0-9_]+_\d+\.webm/);
    expect(mixedArchive).toMatch(/VIDEO_[A-Za-z0-9_]+_\d+\.webm/);

    // Video: player in a dialog, loaded only on demand.
    await page.goto('/admin/memories/video?source=demo');
    await page.locator('ul[aria-label="Daftar video"] > li').first().getByRole('button', { name: /^Putar video/ }).click();
    const video = page.getByRole('dialog').locator('video');
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((player: HTMLVideoElement) => player.currentTime)).toBeGreaterThan(0);
    await page.screenshot({ path: 'artifacts/admin-memories-video-play.png' });
    await page.keyboard.press('Escape');

    // Written wishes and the guest detail section.
    await page.goto('/admin/memories/text?source=demo');
    await page.screenshot({ path: 'artifacts/admin-memories-ucapan.png', fullPage: true });
    await page.locator('ul[aria-label="Daftar ucapan"] > li a[href*="/admin/guests/"]').first().click();
    await expect(page.getByRole('heading', { name: 'Kenangan' })).toBeVisible();
    await page.getByRole('heading', { name: 'Kenangan' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'artifacts/admin-memories-detail-tamu.png', fullPage: true });
});
