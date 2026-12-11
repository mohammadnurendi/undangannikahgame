import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { devLogin } from '../support/admin';
import { closeStation, newGuest, openStation, skipFilm, skipIntroIfShown, submitGuestForm, submitRsvp, tinker, waitForPlay, watchErrors } from '../support/game';

// Game ↔ Laravel API ↔ dashboard, against the local Docker app (dev database, never production).
// Every guest created here is named "Uji E2E …" and removed afterwards (support/teardown.ts).

const feedback = (page: Page) => page.locator('#station-dialog .notice[role="status"]');
const nameField = (page: Page) => page.locator('#station-dialog input[name="name"]');
const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
const unique = (label: string, info: TestInfo) => `Uji E2E ${label} ${info.project.name.replace('game-integration-', '')} ${Date.now() % 100000}`;
const TURNSTILE_DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

/** Server-side facts for one profile, read straight from the dev database. */
function profileFacts(name: string): { visited: number; run: number; history: number; rsvps: number } {
    const out = tinker(
        `$p = App\\Models\\GuestProfile::where('display_name', '${name}')->firstOrFail();` +
            `$r = App\\Models\\Rsvp::where('guest_profile_id', $p->id)->first();` +
            `echo json_encode(['visited' => $p->stations_visited, 'run' => $p->game_run, 'rsvps' => $r ? 1 : 0, 'history' => $r ? App\\Models\\RsvpHistory::where('rsvp_id', $r->id)->count() : 0]);`,
    );

    return JSON.parse(out);
}

async function guestApi(page: Page): Promise<string> {
    const response = await page.request.post('/api/v1/session');
    expect(response.ok()).toBeTruthy();

    return (await response.json()).data.csrfToken;
}

async function switchProfile(page: Page): Promise<void> {
    page.once('dialog', (dialog) => dialog.accept());
    await page.click('#hud-player');
    await expect(page.locator('#profile-picker')).toBeVisible();
    await expect(page.locator('#film-screen')).toBeHidden();
}

test('tamu baru menyelesaikan perjalanan tanpa hadiah/kenangan, lalu datanya muncul di dashboard', async ({ page, browser }, info) => {
    const errors = watchErrors(page);
    const name = unique('Lengkap', info);
    await newGuest(page, name);

    await openStation(page, 'rsvp');
    await expect(nameField(page)).toHaveValue(name);
    await shot(page, info, '10-buku-tamu');
    await submitRsvp(page, 'attending', 3);
    await expect(feedback(page)).toHaveText('Konfirmasi kehadiran terkirim ke mempelai. Hatur nuhun!');
    await shot(page, info, '11-rsvp-berhasil');
    await closeStation(page);

    for (const id of ['gallery', 'event', 'gift', 'wishes']) {
        await openStation(page, id);
        if (id === 'wishes') {
            // Memories are optional: the guest can move on without sending anything.
            await expect(page.locator('#station-dialog').getByRole('button', { name: 'Lewati, lanjut ke Pelaminan' })).toBeVisible();
        }
        await closeStation(page);
        if (id === 'event') {
            await shot(page, info, '12-progres');
        }
    }
    await openStation(page, 'couple');
    await expect(page.locator('#toast')).toContainText('semua pos sudah kamu kunjungi');
    await shot(page, info, '13-pelaminan');
    await closeStation(page);
    await expect(page.locator('#progress-label')).toHaveText('6/6');
    await expect.poll(() => profileFacts(name).visited, { timeout: 15_000 }).toBe(6);

    // Dashboard (local test login): the same guest, RSVP and journey, from the real database.
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 1440, height: 900 } });
    const admin = await context.newPage();
    await devLogin(admin);
    await admin.goto(`/admin/guests?q=${encodeURIComponent(name)}`);
    const row = admin.getByRole('row').filter({ hasText: name });
    await expect(row).toContainText('Hadir');
    await expect(row).toContainText('Selesai');
    await admin.screenshot({ path: `artifacts/${info.project.name}-20-dashboard-data-tamu.png` });

    await row.getByRole('link', { name }).click();
    await expect(admin.getByRole('heading', { name: 'Perjalanan game' })).toBeVisible();
    await expect(admin.getByText('6/6 pos')).toBeVisible();
    await expect(admin.getByText('Sudah diputar')).toBeVisible();
    await admin.screenshot({ path: `artifacts/${info.project.name}-21-dashboard-detail-tamu.png`, fullPage: true });

    await admin.goto(`/admin/rsvps?q=${encodeURIComponent(name)}`);
    await expect(admin.getByRole('row').filter({ hasText: name })).toContainText('3');
    await admin.screenshot({ path: `artifacts/${info.project.name}-22-dashboard-rsvp-dari-game.png` });
    await context.close();

    expect(errors).toEqual([]);
});

test('tiga profil di satu browser: ganti profil, batas profil, dan draf tidak bocor antar-profil', async ({ page }, info) => {
    const errors = watchErrors(page);
    const ayah = unique('Ayah', info);
    const ibu = unique('Ibu', info);
    await newGuest(page, ayah, 'male');

    await openStation(page, 'rsvp');
    await nameField(page).fill('Draf Milik Ayah');
    await closeStation(page);

    await switchProfile(page);
    await page.click('#new-profile-button');
    await page.fill('#guest-name', ibu);
    await submitGuestForm(page);
    await skipIntroIfShown(page);
    await waitForPlay(page);
    await openStation(page, 'rsvp');
    await expect(nameField(page)).toHaveValue(ibu);
    await closeStation(page);

    await switchProfile(page);
    await page.click('#new-profile-button');
    await page.fill('#guest-name', unique('Anak', info));
    await submitGuestForm(page);
    await skipIntroIfShown(page);

    await switchProfile(page);
    await expect(page.locator('.profile-option')).toHaveCount(3);
    await expect(page.locator('#new-profile-button')).toBeHidden();
    await expect(page.locator('#profile-limit')).toContainText('batas 3 profil');
    await page.waitForTimeout(800);
    await shot(page, info, '14-pilih-profil-batas');

    // No bypass by calling the API directly.
    const csrf = await guestApi(page);
    const fourth = await page.request.post('/api/v1/profiles', {
        headers: { 'X-CSRF-Token': csrf, 'X-Turnstile-Token': TURNSTILE_DUMMY_TOKEN },
        data: { displayName: 'Uji E2E Keempat', avatar: 'male' },
    });
    expect(fourth.status()).toBe(409);
    expect((await fourth.json()).code).toBe('PROFILE_LIMIT_REACHED');

    // Back to the first profile: its own unsent draft comes back.
    await page.locator('.profile-option', { hasText: ayah }).click();
    await page.click('#continue-button');
    await expect(page.locator('#intro-scene')).toBeHidden();
    await waitForPlay(page);
    await openStation(page, 'rsvp');
    await expect(nameField(page)).toHaveValue('Draf Milik Ayah');
    await expect(page.locator('#station-dialog')).toContainText('Isian yang belum terkirim dimuat dari perangkat ini.');

    expect(errors).toEqual([]);
});

test('main ulang dari awal hanya mengulang progres; RSVP tetap tersimpan', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Ulang', info);
    await newGuest(page, name);
    await openStation(page, 'rsvp');
    await submitRsvp(page, 'attending', 2);
    await expect(feedback(page)).toContainText('terkirim');
    await closeStation(page);
    await openStation(page, 'gallery');
    await closeStation(page);
    await expect.poll(() => profileFacts(name).visited, { timeout: 15_000 }).toBe(2);

    await page.reload();
    await skipFilm(page);
    await expect(page.locator('.profile-progress')).toHaveText('2/6 pos');
    await page.click('#restart-button');
    await expect(page.locator('#restart-confirm')).toContainText('Konfirmasi kehadiran dan data lainnya tetap tersimpan.');
    await page.click('#restart-yes');
    await expect(page.locator('#game-root')).toHaveClass(/is-playing/);
    await expect(page.locator('#intro-scene')).toBeHidden();
    await expect(page.locator('#progress-label')).toHaveText('0/6');
    await waitForPlay(page);

    await openStation(page, 'rsvp');
    await expect(page.locator('#station-dialog')).toContainText('Konfirmasimu sudah diterima mempelai.');
    await expect(page.locator('#station-dialog select[name="status"]')).toHaveValue('attending');
    await expect(page.locator('#station-dialog select[name="partySize"]')).toHaveValue('2');
    await page.click('#station-dialog button[type="submit"]');
    await expect(feedback(page)).toContainText('terkirim');
    await expect(page.locator('#progress-label')).toHaveText('1/6');

    await expect.poll(() => profileFacts(name), { timeout: 15_000 }).toEqual({ visited: 1, run: 2, rsvps: 1, history: 1 });
    expect(errors).toEqual([]);
});

test('RSVP gagal terkirim: input dan draf bertahan setelah refresh, lalu berhasil saat dicoba lagi', async ({ page }, info) => {
    const errors = watchErrors(page, [/me\/rsvp/, /ERR_INTERNET_DISCONNECTED/, /Failed to load resource/]);
    const name = unique('Gagal', info);
    await newGuest(page, name);
    await openStation(page, 'rsvp');

    await page.route('**/api/v1/me/rsvp', (route) => (route.request().method() === 'PUT' ? route.abort('internetdisconnected') : route.continue()));
    await submitRsvp(page, 'attending', 4);
    await expect(feedback(page)).toContainText('Belum terkirim', { timeout: 20_000 });
    await expect(feedback(page)).toContainText('Isianmu tetap tersimpan di perangkat ini');
    await expect(page.locator('#station-dialog select[name="partySize"]')).toHaveValue('4');
    await expect(page.locator('#progress-label')).toHaveText('0/6');
    await shot(page, info, '15-rsvp-gagal');
    expect(profileFacts(name).rsvps).toBe(0);
    await page.unroute('**/api/v1/me/rsvp');

    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'rsvp');
    await expect(page.locator('#station-dialog')).toContainText('Isian yang belum terkirim dimuat dari perangkat ini.');
    await expect(page.locator('#station-dialog select[name="partySize"]')).toHaveValue('4');
    await page.click('#station-dialog button[type="submit"]');
    await expect(feedback(page)).toHaveText('Konfirmasi kehadiran terkirim ke mempelai. Hatur nuhun!');
    await expect(page.locator('#progress-label')).toHaveText('1/6');
    expect(errors).toEqual([]);
});

test('respons hilang setelah server menyimpan RSVP: dicoba ulang otomatis tanpa duplikat', async ({ page }, info) => {
    const errors = watchErrors(page, [/me\/rsvp/, /Failed to load resource/]);
    const name = unique('Hilang', info);
    await newGuest(page, name);
    await openStation(page, 'rsvp');

    let dropped = false;
    await page.route('**/api/v1/me/rsvp', async (route) => {
        if (route.request().method() === 'PUT' && !dropped) {
            dropped = true;
            await route.fetch(); // the server stores the RSVP…
            return route.abort('connectionreset'); // …but the browser never sees the answer
        }
        return route.continue();
    });
    await submitRsvp(page, 'undecided', 2);
    await expect(feedback(page)).toHaveText('Konfirmasi kehadiran terkirim ke mempelai. Hatur nuhun!', { timeout: 20_000 });
    expect(dropped).toBe(true);
    await expect.poll(() => profileFacts(name), { timeout: 15_000 }).toMatchObject({ rsvps: 1, history: 1, visited: 1 });
    expect(errors).toEqual([]);
});

test('koneksi lambat: status memuat terlihat dan klik ganda tidak menggandakan data', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Lambat', info);
    const slow = (ms: number) => async (route: Parameters<Parameters<Page['route']>[1]>[0]) => {
        if (route.request().method() !== 'GET') await new Promise((resolve) => setTimeout(resolve, ms));
        return route.continue();
    };

    await page.goto('/');
    await skipFilm(page);
    await page.route('**/api/v1/profiles', slow(2500));
    await page.fill('#guest-name', name);
    await page.click('#start-button'); // Lanjut → pilih karakter
    await page.locator('#start-button').dblclick();
    await expect(page.locator('#start-button')).toHaveText('Menyiapkan…');
    await expect(page.locator('#start-button')).toBeDisabled();
    await skipIntroIfShown(page);
    await waitForPlay(page);

    await page.route('**/api/v1/me/rsvp', slow(2500));
    await openStation(page, 'rsvp');
    await page.selectOption('#station-dialog select[name="status"]', 'not_attending');
    const submit = page.locator('#station-dialog button[type="submit"]');
    await submit.click();
    await expect(submit).toHaveText('Mengirim…');
    await expect(submit).toBeDisabled();
    await shot(page, info, '16-rsvp-mengirim');
    await submit.click({ force: true });
    await expect(feedback(page)).toContainText('terkirim', { timeout: 20_000 });

    expect(tinker(`echo App\\Models\\GuestProfile::where('display_name', '${name}')->count();`)).toBe('1');
    await expect.poll(() => profileFacts(name), { timeout: 15_000 }).toMatchObject({ rsvps: 1, history: 1 });
    expect(errors).toEqual([]);
});

test('koneksi terputus saat berjalan: status jelas, lalu progres terkirim saat online lagi', async ({ page, context }, info) => {
    const errors = watchErrors(page, [/progress\/visit/, /ERR_INTERNET_DISCONNECTED/, /Failed to load resource/]);
    const name = unique('Offline', info);
    await newGuest(page, name);
    await openStation(page, 'rsvp');
    await submitRsvp(page, 'attending', 1);
    await expect(feedback(page)).toContainText('terkirim');
    await closeStation(page);
    await expect.poll(() => profileFacts(name).visited, { timeout: 15_000 }).toBe(1);

    await context.setOffline(true);
    await openStation(page, 'gallery');
    await closeStation(page);
    await expect(page.locator('#progress-label')).toHaveText('2/6');
    await expect(page.locator('#sync-status')).toHaveText('Progres belum tersimpan · Coba lagi', { timeout: 20_000 });
    await shot(page, info, '17-koneksi-terputus');
    expect(profileFacts(name).visited).toBe(1);

    await context.setOffline(false);
    await expect(page.locator('#sync-status')).toHaveText('Progres tersimpan', { timeout: 20_000 });
    expect(profileFacts(name).visited).toBe(2);
    expect(errors).toEqual([]);
});

test('sesi yang diblokir admin tidak bisa lanjut; sesi yang hilang dijelaskan dengan jujur', async ({ page, context }, info) => {
    const errors = watchErrors(page, [/status of 40[13]/, /Failed to load resource/]);
    const name = unique('Blokir', info);
    await newGuest(page, name);
    tinker(`App\\Models\\BrowserSession::whereKey(App\\Models\\GuestProfile::where('display_name', '${name}')->value('browser_session_id'))->update(['blocked_at' => now()]);`);

    await openStation(page, 'rsvp');
    await expect(page.locator('#station-dialog')).toContainText('Sesi ini dinonaktifkan oleh pengelola undangan.');
    await closeStation(page);
    await page.reload();
    await page.click('#open-invitation');
    await page.click('#film-skip');
    await expect(page.locator('#guest-status-text')).toHaveText('Sesi ini dinonaktifkan oleh pengelola undangan.');
    await expect(page.locator('#guest-retry')).toBeHidden();
    await page.waitForTimeout(800);
    await shot(page, info, '18-sesi-diblokir');

    // Cookie gone (cleared or expired): a new, empty session; nothing is pretended.
    await context.clearCookies();
    await page.reload();
    await skipFilm(page);
    await expect(page.locator('#welcome-form')).toBeVisible();
    await expect(page.locator('#profile-picker')).toBeHidden();
    expect(errors).toEqual([]);
});

test('manipulasi progres lewat API ditolak server', async ({ page }, info) => {
    const errors = watchErrors(page);
    await newGuest(page, unique('Manipulasi', info));
    const csrf = await guestApi(page);

    const skip = await page.request.post('/api/v1/me/progress/visit', { headers: { 'X-CSRF-Token': csrf }, data: { station: 'couple' } });
    expect(skip.status()).toBe(409);
    expect((await skip.json()).code).toBe('STATION_LOCKED');

    const noRsvp = await page.request.post('/api/v1/me/progress/visit', { headers: { 'X-CSRF-Token': csrf }, data: { station: 'rsvp' } });
    expect((await noRsvp.json()).code).toBe('RSVP_REQUIRED');

    const noCsrf = await page.request.post('/api/v1/me/progress/visit', { data: { station: 'rsvp' } });
    expect(noCsrf.status()).toBe(419);

    const otherProfile = await page.request.get('/api/v1/me/progress', { headers: { 'X-Guest-Profile': '01aaaaaaaaaaaaaaaaaaaaaaaa' } });
    expect((await otherProfile.json()).code).toBe('PROFILE_CHANGED');
    expect(errors).toEqual([]);
});

test('RSVP ditutup admin: tamu tetap bisa melanjutkan perjalanan', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Tutup', info);
    tinker("App\\Models\\WeddingSetting::where('key', 'rsvp.enabled')->update(['value' => json_encode(false)]);");
    try {
        await newGuest(page, name);
        await openStation(page, 'rsvp');
        await expect(page.locator('#station-dialog')).toContainText('Konfirmasi kehadiran sedang ditutup oleh mempelai.');
        await shot(page, info, '19-rsvp-ditutup');
        await page.getByRole('button', { name: 'Lanjutkan perjalanan' }).click();
        await expect(page.locator('#progress-label')).toHaveText('1/6');
        await expect.poll(() => profileFacts(name), { timeout: 15_000 }).toMatchObject({ visited: 1, rsvps: 0 });
    } finally {
        tinker("App\\Models\\WeddingSetting::where('key', 'rsvp.enabled')->update(['value' => json_encode(true)]);");
    }
    expect(errors).toEqual([]);
});

test('dua tab dengan profil berbeda: progres dan data tidak pernah tertukar', async ({ page, context }, info) => {
    const errors = watchErrors(page, [/status of 409/, /Failed to load resource/]);
    const ayah = unique('TabAyah', info);
    const ibu = unique('TabIbu', info);
    await newGuest(page, ayah, 'male');
    await openStation(page, 'rsvp');
    await submitRsvp(page, 'attending', 2);
    await expect(feedback(page)).toContainText('terkirim');
    await closeStation(page);
    await expect.poll(() => profileFacts(ayah).visited, { timeout: 15_000 }).toBe(1);

    // Second tab, same browser session: switches the session's active profile to a new one.
    const tab2 = await context.newPage();
    await tab2.goto('/');
    await skipFilm(tab2);
    await tab2.click('#new-profile-button');
    await tab2.fill('#guest-name', ibu);
    await submitGuestForm(tab2);
    await skipIntroIfShown(tab2);
    await waitForPlay(tab2);

    // Back in the first tab (still showing Ayah): the write is refused, nothing lands on Ibu.
    await page.bringToFront();
    await openStation(page, 'gallery');
    await closeStation(page);
    await expect(page.locator('#sync-status')).toContainText('Profil tamu diganti di tab lain', { timeout: 15_000 });
    expect(profileFacts(ayah).visited).toBe(1);
    expect(profileFacts(ibu).visited).toBe(0);
    expect(errors).toEqual([]);
});

test('Turnstile (kunci uji resmi Cloudflare): token dummy terkirim, widget gagal ditolak, script gagal dimuat bisa dicoba lagi', async ({ page }, info) => {
    const errors = watchErrors(page, [/challenges\.cloudflare\.com/, /Failed to load resource/, /status of 403/]);
    let token: string | null = null;
    page.on('request', (r) => {
        if (r.url().endsWith('/api/v1/profiles') && r.method() === 'POST') token = r.headers()['x-turnstile-token'] ?? null;
    });

    // 1) Script unreachable: friendly message, nothing created, works after retry.
    await page.route('https://challenges.cloudflare.com/turnstile/**', (route) => route.abort('internetdisconnected'));
    await page.goto('/');
    await skipFilm(page);
    const name = unique('Turnstile', info);
    await page.fill('#guest-name', name);
    await submitGuestForm(page);
    await expect(page.locator('#welcome-error')).toContainText('Verifikasi keamanan belum dapat dimuat');
    expect(token).toBeNull();
    await page.unroute('https://challenges.cloudflare.com/turnstile/**');

    // 2) Always-fail test sitekey (2x…AB): the widget refuses, no request with a token is made.
    await page.route('**/api/v1/session', async (route) => {
        // Replayed from the test runner: keep the browser's same-origin marker, or the CSRF check (rightly) refuses it.
        const response = await route.fetch({ headers: { ...route.request().headers(), 'sec-fetch-site': 'same-origin' } });
        const body = await response.json();
        if (!body.data) throw new Error(`session ${response.status()}: ${JSON.stringify(body)}`);
        body.data.turnstileSiteKey = '2x00000000000000000000AB';
        await route.fulfill({ response, json: body });
    });
    await page.reload();
    await skipFilm(page);
    await page.fill('#guest-name', name);
    await submitGuestForm(page);
    await expect(page.locator('#welcome-error')).toContainText('Verifikasi keamanan gagal', { timeout: 20_000 });
    expect(token).toBeNull();
    await page.unroute('**/api/v1/session');

    // 3) Always-pass test sitekey (dev .env): the dummy token reaches the server, which verifies it with the test secret.
    await page.reload();
    await skipFilm(page);
    await page.fill('#guest-name', name);
    await submitGuestForm(page);
    await skipIntroIfShown(page);
    expect(token).toBe(TURNSTILE_DUMMY_TOKEN);
    expect(tinker(`echo App\\Models\\GuestProfile::where('display_name', '${name}')->count();`)).toBe('1');
    expect(errors).toEqual([]);
});
