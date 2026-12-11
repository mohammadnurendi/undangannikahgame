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
    await page.click('#open-invitation'); // Buka Undangan → Kisah Kami
    await page.waitForTimeout(3000);
    const faces = images.filter((p) => p.startsWith('/img/wajah/'));
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.length, 'faces load per scene, not all 20 at once').toBeLessThanOrEqual(12);
    expect(images).toContain('/img/badan/guest-male-walk.webp');
    expect(images.filter((p) => /^\/img\/(groom|bride)-walk\.webp$/.test(p)), 'original couple sprites only on failure').toEqual([]);

    await skipFilm(page);
    await expect(page.locator('.logo-name').first()).toHaveText('Nazhifa');
    await expect(page).toHaveTitle('A Special Chapter - Nazhifa & Yadul');
    await page.waitForTimeout(800);
    await shot(page, info, '60-judul');

    await page.click('#replay-film');
    await expect(page.locator('#film-screen')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.click('#film-skip');
    await expect(page.locator('#welcome-screen')).toBeVisible();
    expect(errors).toEqual([]);
});

test('alur baru: buka undangan → kisah → sambutan (percepat, ketukan, ulangi) → nama → karakter → taman; refresh → lanjutkan', async ({ page }, info) => {
    const errors = watchErrors(page);
    const audio: string[] = [];
    page.on('request', (r) => { if (/\/audio\/sambutan\/|speech/.test(r.url())) audio.push(r.url()); });
    await page.goto('/');
    await expect(page.locator('#film-cover')).toBeVisible();
    await expect(page.locator('#welcome-screen')).toBeHidden();
    await shot(page, info, '58-buka-undangan');
    await page.click('#open-invitation');
    await expect(page.locator('#film-cover')).toBeHidden();
    await page.click('#film-skip');
    // Sambutan sebelum isi nama: form belum tampil.
    const box = page.locator('#talk-box');
    await expect(page.locator('#talk-name')).toHaveText('Nazhifa & Yadul', { timeout: 15_000 });
    await expect(page.locator('#welcome-screen')).toBeHidden();
    await expect(box).toHaveClass(/is-both/);
    await expect(page.locator('#talk-portrait-2')).toBeVisible();
    await expect(page.locator('#talk-text')).toHaveText('Surprise! It’s our special day!', { timeout: 10_000 });
    await shot(page, info, '63-sambutan-bersama');

    // Record every finished line (speaker, text, knock effect) without racing the auto-advance.
    await page.evaluate(() => {
        const w = window as unknown as { __lines: string[][] };
        w.__lines = [];
        const box = document.getElementById('talk-box')!;
        new MutationObserver(() => {
            const text = document.getElementById('talk-text')!.textContent ?? '';
            const last = w.__lines[w.__lines.length - 1];
            if (box.classList.contains('is-knock') && last && last[1] === 'Knock, knock!') last[2] = 'knock';
            if (box.classList.contains('is-ready') && text && (!last || last[1] !== text)) w.__lines.push([document.getElementById('talk-name')!.textContent ?? '', text, box.classList.contains('is-knock') ? 'knock' : '']);
        }).observe(box, { attributes: true, attributeFilter: ['class'] });
    });
    await page.click('#intro-fast');
    await expect(page.locator('#intro-fast')).toHaveAttribute('aria-pressed', 'true');
    await box.click(); // ketuk = lanjut ke kalimat 2; sisanya berjalan otomatis (Percepat)
    // Tamu tidak pernah terjebak: "Lewati" selalu tersedia selama sambutan berjalan.
    await expect(page.locator('#intro-skip')).toBeVisible();
    await expect(page.locator('#intro-skip')).toBeEnabled();
    // Naskah ±10,5 dtk dengan Percepat pada timer normal; perangkat lambat menunda timer, jadi beri ruang.
    await expect(page.locator('#intro-enter')).toBeVisible({ timeout: 30_000 });
    const lines = await page.evaluate(() => (window as unknown as { __lines: string[][] }).__lines);
    expect(lines.map(([speaker, text]) => [speaker, text])).toEqual([
        ['Nazhifa', 'Terima kasih sudah membuka undangan ini.'], ['Yadul', 'Knock, knock!'], ['Nazhifa', 'Who’s there?'],
        ['Nazhifa & Yadul', 'Dua orang yang sedang berbahagia dan ingin berbagi kabar baik!'], ['Yadul', 'Kami sedang mempersiapkan satu hari penuh makna, cerita, dan kebahagiaan.'],
        ['Nazhifa', 'Semoga kalian bisa merasakan antusiasmenya yaaa!'], ['Nazhifa & Yadul', 'Your presence means a lot to us!']]);
    expect(lines[1][2], 'door-knock effect on "Knock, knock!"').toBe('knock');
    await expect(page.locator('#intro-enter')).toHaveText('Lanjut isi buku tamu');
    await page.click('#intro-replay');
    await expect(page.locator('#talk-count')).toHaveText('1 / 8', { timeout: 10_000 });
    await page.click('#intro-skip');
    await expect(page.locator('#intro-scene')).toBeHidden();

    // Nama → Lanjut → karakter (bisa kembali ubah nama) → Mulai perjalanan → taman tanpa sambutan ulang.
    const name = unique('Sambutan', info);
    await expect(page.locator('#welcome-form')).toBeVisible();
    await expect(page.locator('#avatar-step')).toBeHidden();
    await page.click('#start-button');
    await expect(page.locator('#guest-name-error')).toBeVisible(); // nama wajib
    await page.fill('#guest-name', name);
    await page.click('#start-button');
    await expect(page.locator('#avatar-step')).toBeVisible();
    await expect(page.locator('#name-step')).toBeHidden();
    await expect(page.locator('#start-button')).toHaveText('Mulai perjalanan');
    await page.click('#back-to-name');
    await expect(page.locator('#guest-name')).toHaveValue(name);
    await page.click('#start-button');
    await page.locator('.avatar-option input[value="male"]').check({ force: true });
    await shot(page, info, '62-pilih-karakter');
    await page.click('#start-button');
    await waitForPlay(page);
    await expect(page.locator('#intro-scene')).toBeHidden();
    await expect.poll(() => tinker(`echo App\\Models\\GuestProfile::where('display_name', '${name}')->value('intro_seen_at') ? 'yes' : 'no';`)).toBe('yes');

    // Refresh: profil tetap ada → buka undangan → kisah → daftar profil (tanpa sambutan) → lanjutkan perjalanan.
    await page.reload();
    await page.click('#open-invitation');
    await page.click('#film-skip');
    await expect(page.locator('#profile-picker')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#intro-scene')).toBeHidden();
    await page.click('#continue-button');
    await waitForPlay(page);
    expect(audio, 'no greeting audio / voice-over in this version').toEqual([]);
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
        // The dialog closes while the player walks up and greets, then reopens with the doa.
        await expect(dialog(page)).not.toHaveAttribute('open', '');
        if (round === 2) await shot(page, info, '61-salaman-animasi');
        await expect(dialog(page)).toHaveAttribute('open', '', { timeout: 20_000 });
        await expect(page.locator('#dialog-title')).toHaveText('Salaman & doa');
        const arab = dialog(page).locator('.doa-arab');
        await expect(arab).toHaveAttribute('dir', 'rtl');
        await expect(arab).toContainText('بَارَكَ اللَّهُ لَكُمَا');
        await expect(dialog(page)).toContainText('Barakallahu lakuma wa baraka ‘alaikuma wa jama‘a bainakuma fi khair.');
        await expect(dialog(page)).toContainText('menyatukan kalian dalam kebaikan');
        await expect(dialog(page).locator('.doa-thanks')).toContainText('Aamiin, terima kasih doanya');
        // Opens at the top (Arabic first) and the Arabic line fits (no horizontal overflow on narrow screens).
        await expect(arab).toBeInViewport();
        expect(await arab.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await expect(dialog(page).locator('.doa-thanks')).toHaveCSS('opacity', '1');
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
    await expect(dialog(page).getByRole('link', { name: 'Buka Google Maps' })).toHaveAttribute('href', 'https://maps.app.goo.gl/4jjPf27UDL9KAkFx6');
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
