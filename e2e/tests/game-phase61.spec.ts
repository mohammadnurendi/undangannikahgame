import type { Page, Request, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { devLogin } from '../support/admin';
import { newGuest, openStation, skipFilm, skipIntro, tinker, waitForPlay, watchErrors } from '../support/game';

// Phase 6.1: photo faces, revised film, salaman & doa, official event data, read-only admin preview.

const dialog = (page: Page) => page.locator('#station-dialog');
const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
const unique = (label: string, info: TestInfo) => `Uji E2E 61 ${label} ${info.project.name.replace('game61-', '')} ${Date.now() % 100000}`;
const writes = (requests: Request[]) => requests.filter((r) => r.url().includes('/api/v1/') && !r.url().includes('/api/v1/content/') && r.method() !== 'GET');

/** New guest resumed with `visited` stations already done (server state set directly). */
async function resumeAt(page: Page, name: string, visited: number): Promise<void> {
    await newGuest(page, name);
    tinker(`App\\Models\\GuestProfile::where('display_name', '${name}')->update(['stations_visited' => ${visited}, 'game_started_at' => now()]);`);
    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
}

test('wajah foto: sprite body-only, dimuat bertahap, tanpa kepala lama; film bisa diputar ulang', async ({ page }, info) => {
    const errors = watchErrors(page);
    const images: string[] = [];
    page.on('request', (r) => { if (r.resourceType() === 'image') images.push(new URL(r.url()).pathname); });
    await page.goto('/');
    await page.waitForTimeout(3000);
    const faces = images.filter((p) => p.startsWith('/img/wajah/'));
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.length, 'faces load per scene, not all 20 at once').toBeLessThanOrEqual(12);
    expect(images).toContain('/img/badan/guest-male-walk.webp');
    expect(images.filter((p) => /^\/img\/(groom|bride)-walk\.webp$/.test(p)), 'original couple sprites only on failure').toEqual([]);

    await skipFilm(page);
    await expect(page.locator('.logo-name').first()).toHaveText('Yadul');
    await expect(page).toHaveTitle('Jalan Berdua — Yadul & Rahma');
    await page.waitForTimeout(800);
    await shot(page, info, '60-judul');

    await page.click('#replay-film');
    await expect(page.locator('#film-screen')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.click('#film-skip');
    await expect(page.locator('#welcome-screen')).toBeVisible();
    expect(errors).toEqual([]);
});

test('salaman & doa: berulang, RTL terbaca, tanpa data baru', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Salaman', info);
    await resumeAt(page, name, 5);
    await openStation(page, 'couple');
    await expect(dialog(page)).toContainText('Muhammad Rifqi Iyadul Husni');
    await expect(dialog(page)).toContainText('Nazhifa Rahmani Syarifah');
    await expect(dialog(page)).toContainText('Bapak Samuri, M.Pd.');
    await expect(dialog(page).getByRole('link', { name: '@rifqimuhammad522' })).toHaveAttribute('href', 'https://www.instagram.com/rifqimuhammad522/');
    const before = tinker(`$p = App\\Models\\GuestProfile::where('display_name', '${name}')->sole(); echo json_encode([$p->stations_visited, App\\Models\\Rsvp::count(), App\\Models\\Memory::count(), App\\Models\\Gift::count(), App\\Models\\AuditLog::count()]);`);

    const requests: Request[] = [];
    page.on('request', (r) => requests.push(r));
    for (let round = 1; round <= 2; round++) {
        const trigger = round === 1 ? dialog(page).getByRole('button', { name: 'Salaman & Ucapkan Doa' }) : dialog(page).getByRole('button', { name: 'Salaman lagi' });
        await trigger.click();
        await expect(page.locator('#dialog-title')).toHaveText('Salaman & doa', { timeout: 20_000 });
        const arab = dialog(page).locator('.doa-arab');
        await expect(arab).toHaveAttribute('dir', 'rtl');
        await expect(arab).toContainText('بَارَكَ اللَّهُ لَكُمَا');
        await expect(dialog(page)).toContainText('Bārakallāhu lakumā');
        await expect(dialog(page)).toContainText('menyatukan kalian dalam kebaikan');
        await expect(dialog(page).locator('.doa-thanks')).toContainText('Aamiin, terima kasih doanya');
        // Arabic line fits the dialog (no horizontal overflow on narrow screens).
        expect(await arab.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    await shot(page, info, '61-doa');
    expect(writes(requests), 'salaman sends nothing to the server').toEqual([]);
    await page.click('#dialog-close');
    await expect(dialog(page)).not.toHaveAttribute('open', '');
    const after = tinker(`$p = App\\Models\\GuestProfile::where('display_name', '${name}')->sole(); echo json_encode([$p->stations_visited, App\\Models\\Rsvp::count(), App\\Models\\Memory::count(), App\\Models\\Gift::count(), App\\Models\\AuditLog::count()]);`);
    expect(after).toBe(before);
    expect(errors).toEqual([]);
});

test('pos acara: Ahad 27 Desember 2026, hitung mundur ke akad, resepsi sampai selesai', async ({ page }, info) => {
    const errors = watchErrors(page);
    await resumeAt(page, unique('Acara', info), 2);
    await openStation(page, 'event');
    await expect(dialog(page).locator('.event-countdown')).toHaveText(/^Menuju akad nikah: (\d+ hari )?\d+ jam \d+ menit lagi$/);
    await expect(dialog(page)).toContainText('Ahad, 27 Desember 2026');
    await expect(dialog(page)).toContainText('08.00 WIB');
    await expect(dialog(page)).toContainText('11.00 WIB – sampai selesai');
    await expect(dialog(page)).toContainText('Aula Masjid Agung Assalaam');
    await expect(dialog(page)).toContainText('Jl. Babakan No. 9, RT 01/RW 01, Ciburial, Dago Atas, Bandung');
    await expect(dialog(page).getByRole('button', { name: 'Peta belum tersedia' })).toBeDisabled();
    await shot(page, info, '62-acara');
    expect(errors).toEqual([]);
});

test('pratinjau admin: game bisa dicoba tanpa membuat tamu/RSVP sungguhan', async ({ page }, info) => {
    test.skip(!info.project.name.endsWith('desktop'), 'once is enough');
    await devLogin(page);
    const requests: Request[] = [];
    page.on('request', (r) => requests.push(r));
    await page.goto('/admin/content/preview');
    await expect(page).toHaveURL(/pratinjau=1/);
    await skipFilm(page);
    await expect(page.locator('.preview-banner')).toBeVisible();
    const name = unique('Pratinjau', info);
    await page.fill('#guest-name', name);
    await page.locator('.avatar-option input[value="female"]').check({ force: true });
    await page.click('#start-button');
    await skipIntro(page);
    await waitForPlay(page);
    await openStation(page, 'rsvp');
    await page.selectOption('#station-dialog select[name="status"]', 'attending');
    await page.click('#station-dialog button[type="submit"]');
    await expect(dialog(page)).toContainText('Pratinjau admin: konfirmasi tidak dikirim (hanya simulasi).');
    expect(requests.filter((r) => r.url().includes('/api/v1/') && !r.url().includes('/api/v1/content/')), 'no guest API call in preview').toEqual([]);
    expect(tinker(`echo App\\Models\\GuestProfile::where('display_name', '${name}')->count();`)).toBe('0');
    await page.getByRole('link', { name: 'Keluar pratinjau' }).click({ force: true });
});

test('wajah gagal dimuat: sprite asli dipakai, game tetap jalan', async ({ page }) => {
    test.skip(!test.info().project.name.endsWith('desktop'), 'once is enough');
    await page.route('**/img/wajah/**', (route) => route.abort());
    const errors = watchErrors(page, [/Failed to load resource/, /\/img\/wajah\//]);
    const images: string[] = [];
    page.on('request', (r) => { if (r.resourceType() === 'image') images.push(new URL(r.url()).pathname); });
    await page.goto('/');
    await skipFilm(page);
    await expect.poll(() => images.includes('/img/groom-walk.webp'), { timeout: 10_000 }).toBe(true);
    expect(errors).toEqual([]);
});
