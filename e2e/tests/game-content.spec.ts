import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { Browser, Page, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { devLogin } from '../support/admin';
import { newGuest, openStation, skipFilm, tinker, waitForPlay, watchErrors } from '../support/game';

// Konten Undangan end to end: dashboard draft → real game preview → publish → guests → rollback.
// The local dev content is snapshotted before and restored afterwards (revisions/assets made here are removed).

const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
const field = (page: Page, id: string) => page.locator(`[id="${id}"]`);
const station = (page: Page, id: string) => page.locator(`#journey-menu [data-station="${id}"]`);
let snapshot = '';

test.beforeAll(() => {
    snapshot = tinker("echo json_encode(['sections' => DB::table('content_sections')->get(), 'rev' => (int) DB::table('content_revisions')->max('id'), 'at' => now()->subSecond()->toDateTimeString()]);");
});

test.afterAll(() => {
    const s = JSON.parse(snapshot) as { sections: { key: string; published_revision_id: number | null; draft_revision_id: number | null; lock_version: number }[]; rev: number; at: string };
    const rows = s.sections.map((r) => `['${r.key}', ${r.published_revision_id ?? 'null'}, ${r.draft_revision_id ?? 'null'}, ${r.lock_version}]`).join(',');
    tinker(
        `foreach ([${rows}] as [$k, $p, $d, $l]) { DB::table('content_sections')->where('key', $k)->update(['published_revision_id' => $p, 'draft_revision_id' => $d, 'lock_version' => $l]); }` +
            `DB::table('content_revisions')->where('id', '>', ${s.rev})->delete();` +
            `$assets = DB::table('content_assets')->where('created_at', '>=', '${s.at}');` +
            `Storage::disk(config('wedding.content.disk'))->delete($assets->pluck('storage_key')->all()); $assets->delete();` +
            "Cache::forget('content:published');",
    );
});

/** A guest browser with no admin cookies: sees only published content. */
async function guestPage(browser: Browser, info: TestInfo): Promise<Page> {
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: info.project.use.viewport ?? undefined });
    const page = await context.newPage();
    await page.goto('/');
    await skipFilm(page);
    return page;
}

async function saveDraft(page: Page): Promise<void> {
    await expect(page.getByText('Ada perubahan belum disimpan.')).toBeVisible();
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByText('Draf disimpan. Belum tampil ke tamu sampai dipublikasikan.')).toBeVisible();
}

/** Waits for the specific version in the history (a toast from an earlier publish may still be on screen). */
async function publish(page: Page, version?: number): Promise<void> {
    await page.getByRole('button', { name: 'Publikasikan' }).click();
    const dialog = page.getByRole('dialog');
    // The draft's number comes from the confirmation dialog: local dev data may already hold older revisions.
    const draft = Number((/Draf versi (\d+)/.exec((await dialog.textContent()) ?? '') ?? [])[1]);
    if (version !== undefined && process.env.CI) expect(draft).toBe(version);
    await dialog.getByRole('button', { name: 'Publikasikan' }).click();
    await expect(page.getByText(`Versi ${draft} · tampil`)).toBeVisible({ timeout: 10_000 });
}

test('draf → pratinjau di game → publikasi → rollback', async ({ page, browser }, info) => {
    await devLogin(page);
    await page.goto('/admin/content/game');
    await field(page, 'f-stations.rsvp.title').fill('Buku Tamu E2E');
    await field(page, 'f-stations.rsvp.guard').fill('Halo dari E2E, isi buku tamu ya!');
    await saveDraft(page);
    await shot(page, info, '50-editor-draf');

    const guest = await guestPage(browser, info);
    const guestErrors = watchErrors(guest);
    await expect(station(guest, 'rsvp')).toHaveText(/Buku Tamu$/);
    expect(await guest.evaluate(() => (window as unknown as { WEDDING_CONTENT?: { preview: boolean } }).WEDDING_CONTENT?.preview)).toBe(false);

    // Preview opens the real game in a new tab with drafts and a visible banner.
    const [preview] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Pratinjau di game' }).click()]);
    await skipFilm(preview);
    await expect(preview.locator('.preview-banner')).toContainText('PRATINJAU DRAF');
    await expect(station(preview, 'rsvp')).toHaveText(/Buku Tamu E2E$/);
    await shot(preview, info, '51-pratinjau-game');
    await preview.getByRole('link', { name: 'Keluar pratinjau' }).click();
    await skipFilm(preview);
    await expect(preview.locator('.preview-banner')).toHaveCount(0);
    await expect(station(preview, 'rsvp')).toHaveText(/Buku Tamu$/);
    await preview.close();

    await publish(page, 1);
    await guest.reload();
    await skipFilm(guest);
    await expect(station(guest, 'rsvp')).toHaveText(/Buku Tamu E2E$/);
    await expect(guest.locator('.preview-banner')).toHaveCount(0);

    // Second version, then roll back to the first.
    await field(page, 'f-stations.rsvp.title').fill('Buku Tamu E2E 2');
    await saveDraft(page);
    await publish(page, 2);
    await guest.reload();
    await skipFilm(guest);
    await expect(station(guest, 'rsvp')).toHaveText(/Buku Tamu E2E 2$/);

    await page.getByRole('button', { name: /^Pulihkan versi/ }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Pulihkan & publikasikan' }).click();
    await expect(page.getByText(/dipulihkan dan dipublikasikan sebagai versi baru/)).toBeVisible();
    await shot(page, info, '52-riwayat-rollback');
    await guest.reload();
    await skipFilm(guest);
    await expect(station(guest, 'rsvp')).toHaveText(/Buku Tamu E2E$/);
    expect(guestErrors).toEqual([]);
});

test('jadwal WIB dan foto galeri tampil di pos game setelah dipublikasikan', async ({ page, browser }, info) => {
    await devLogin(page);
    await page.goto('/admin/content/event');
    await field(page, 'f-akad.startsAt').fill('2027-01-10T08:00');
    await field(page, 'f-akad.endsAt').fill('2027-01-10T07:00');
    await field(page, 'f-venue.mapsUrl').fill('https://evil.example/maps');
    await page.getByRole('button', { name: 'Simpan draf' }).click();
    await expect(page.getByText('Waktu selesai harus setelah waktu mulai.')).toBeVisible();
    await expect(page.getByText('Hanya tautan Google Maps (https) yang diizinkan.')).toBeVisible();
    await field(page, 'f-akad.endsAt').fill('2027-01-10T10:00');
    await field(page, 'f-venue.mapsUrl').fill('https://maps.app.goo.gl/uji');
    await field(page, 'f-venue.name').fill('Gedung Uji E2E');
    await saveDraft(page);
    await publish(page, 1);

    // Gallery: a real PNG made by ffmpeg in the dev container, uploaded through the editor.
    const png = execFileSync('docker', ['compose', 'exec', '-T', 'app', 'ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=pink:size=480x320', '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], {
        cwd: resolve(import.meta.dirname, '../..'),
    });
    await page.goto('/admin/content/gallery');
    await page.getByRole('button', { name: /Tambah foto/ }).click();
    await field(page, 'f-items-0-image').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByText(/480×320 px/)).toBeVisible();
    await field(page, 'f-items-0-alt').fill('Foto uji E2E berwarna merah muda');
    await saveDraft(page);
    await publish(page, 1);
    await shot(page, info, '53-editor-galeri');

    const guest = await guestPage(browser, info);
    const errors = watchErrors(guest);
    const name = `Uji E2E Konten ${Date.now() % 100000}`;
    await newGuest(guest, name);
    tinker(`App\\Models\\GuestProfile::where('display_name', '${name}')->update(['stations_visited' => 3, 'game_started_at' => now()]);`);
    await guest.reload();
    await skipFilm(guest);
    await guest.click('#continue-button');
    await waitForPlay(guest);
    await openStation(guest, 'gallery');
    const image = guest.locator('#station-dialog img.gallery-image').first();
    await expect(image).toHaveAttribute('alt', 'Foto uji E2E berwarna merah muda');
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(480);
    await guest.click('#dialog-close');
    await openStation(guest, 'event');
    await expect(guest.locator('#station-dialog')).toContainText('10 Januari 2027');
    await expect(guest.locator('#station-dialog')).toContainText('Gedung Uji E2E');
    await expect(guest.locator('#station-dialog a[href="https://maps.app.goo.gl/uji"]')).toBeVisible();
    await shot(guest, info, '54-pos-acara');
    expect(errors).toEqual([]);
});
