import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { closeStation, newGuest, openStation, skipFilm, skipIntroIfShown, submitGuestForm, tinker, waitForPlay, watchErrors } from '../support/game';
import { devLogin } from '../support/admin';

// Pos Ucapan against the real API with Chromium's fake camera/microphone (beep + test pattern).
// These are real MediaRecorder recordings validated by the real server, but NOT real phones or real voices.

const dialog = (page: Page) => page.locator('#station-dialog');
const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
const unique = (label: string, info: TestInfo) => `Uji E2E ${label} ${info.project.name.replace('game-memories-', '')} ${Date.now() % 100000}`;

type Facts = { kind: string; used: number; versions: number; mime: string | null; bytes: number; duration: number | null; width: number | null; height: number | null }[];

function facts(name: string): Facts {
    return JSON.parse(
        tinker(
            `$p = App\\Models\\GuestProfile::where('display_name', '${name}')->firstOrFail();` +
                `echo json_encode(App\\Models\\Memory::with('activeVersion')->where('guest_profile_id', $p->id)->get()->map(fn ($m) => [` +
                `'kind' => $m->kind, 'used' => $m->successful_count, 'versions' => $m->versions()->count(), 'mime' => $m->activeVersion?->mime,` +
                `'bytes' => $m->activeVersion?->bytes, 'duration' => $m->activeVersion?->duration_ms, 'width' => $m->activeVersion?->width, 'height' => $m->activeVersion?->height])->values());`,
        ),
    );
}

/** New guest who already passed stations 1–4 (server state set directly), resumed at Pos Ucapan. */
async function atWishes(page: Page, name: string): Promise<void> {
    await newGuest(page, name);
    tinker(`App\\Models\\GuestProfile::where('display_name', '${name}')->update(['stations_visited' => 4, 'game_started_at' => now()]);`);
    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'wishes');
    await expect(dialog(page).locator('.memory-card')).toHaveCount(3);
}

async function record(page: Page, kind: 'audio' | 'video', stopAfterMs?: number): Promise<void> {
    await dialog(page).locator(`.memory-card[data-kind="${kind}"] button`).click();
    await dialog(page).getByRole('button', { name: kind === 'audio' ? 'Mulai merekam' : 'Nyalakan kamera' }).click();
    if (kind === 'video') {
        await dialog(page).getByRole('button', { name: /Mulai rekam/ }).click();
    }
    await expect(dialog(page).locator('.memory-rec')).toBeVisible({ timeout: 10_000 });
    if (stopAfterMs) {
        await page.waitForTimeout(stopAfterMs);
        await dialog(page).getByRole('button', { name: 'Berhenti' }).click();
    }
    await expect(dialog(page).getByRole('heading', { name: /^Pratinjau/ })).toBeVisible({ timeout: 20_000 });
    // The preview opens at the top (landscape regression: it used to keep the recorder's scroll position).
    expect(await dialog(page).locator('.dialog-body').evaluate((body) => body.scrollTop)).toBe(0);
}

async function send(page: Page, kind: 'audio' | 'video'): Promise<void> {
    await dialog(page).locator('input[name="consent"]').check();
    await dialog(page).getByRole('button', { name: kind === 'audio' ? /Kirim (voice note|revisi|lagi)/ : /Kirim (video|revisi|lagi)/ }).click();
}

test('ucapan tulisan: draf, pratinjau, kirim, revisi, lalu kesempatan habis', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Ucapan', info);
    await atWishes(page, name);
    await shot(page, info, '30-pos-ucapan');

    await dialog(page).locator('.memory-card[data-kind="text"] button').click();
    await page.fill('#memory-text', 'Selamat menempuh hidup baru, semoga sakinah!');
    await expect(dialog(page).locator('.memory-preview-text')).toHaveText('Selamat menempuh hidup baru, semoga sakinah!');
    await expect(dialog(page).locator('.field-counter')).toContainText('44/500');
    await shot(page, info, '31-form-ucapan');

    await dialog(page).getByRole('button', { name: 'Kirim ucapan' }).click();
    await expect(dialog(page)).toContainText('Centang persetujuan penyimpanan terlebih dahulu.');
    await dialog(page).locator('input[name="consent"]').check();
    await dialog(page).getByRole('button', { name: 'Kirim ucapan' }).click();
    await expect(dialog(page)).toContainText('Ucapanmu sudah diterima mempelai.');
    await expect(dialog(page).locator('.memory-card[data-kind="text"]')).toContainText('Sisa 1 kali revisi.');

    await dialog(page).getByRole('button', { name: 'Ubah ucapan' }).click();
    await page.fill('#memory-text', 'Revisi: barakallahu lakuma.');
    await dialog(page).locator('input[name="consent"]').check();
    await dialog(page).getByRole('button', { name: 'Kirim revisi' }).click();
    await expect(dialog(page).locator('.memory-card[data-kind="text"]')).toContainText('Kesempatan kirim sudah habis');
    await expect(dialog(page).locator('.memory-card[data-kind="text"] button')).toHaveCount(0);
    await shot(page, info, '32-kuota-habis');

    expect(facts(name)).toEqual([expect.objectContaining({ kind: 'text', used: 2, versions: 2 })]);
    expect(errors).toEqual([]);
});

test('Doa-doa Baik: hanya ucapan yang diizinkan tampil, rekaman tetap pribadi, admin bisa menyembunyikan', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'game-memories-desktop', 'Alur lintas tamu & dashboard cukup diuji di satu ukuran.');
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    const name = unique('Publik', info);
    const words = `Doa terbuka dari ${name}`;
    await atWishes(page, name);
    await expect(dialog(page).locator('.wish-section')).toContainText('Doa-doa Baik');

    await dialog(page).locator('.memory-card[data-kind="text"] button').click();
    await page.fill('#memory-text', words);
    await dialog(page).locator('input[name="consent"]').check();
    await expect(dialog(page).locator('input[name="public"]')).not.toBeChecked(); // private unless the guest opts in
    await dialog(page).locator('input[name="public"]').check();
    await dialog(page).getByRole('button', { name: 'Kirim ucapan' }).click();
    await expect(dialog(page)).toContainText('Ucapanmu sudah diterima mempelai.');
    await expect(dialog(page).locator('.wish-card', { hasText: words })).toBeVisible({ timeout: 15_000 });

    // A voice note from the same guest never becomes public.
    await dialog(page).locator('.memory-card[data-kind="audio"] button').click();
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible();
    await page.waitForTimeout(1500);
    await dialog(page).getByRole('button', { name: 'Berhenti' }).click();
    await send(page, 'audio');
    await expect(dialog(page)).toContainText('Voice note kamu sudah diterima mempelai.', { timeout: 30_000 });
    const list = (await (await page.request.get('/api/v1/wishes')).json()) as { data: Record<string, unknown>[] };
    expect(list.data.find((w) => w.text === words)).toBeTruthy();
    for (const wish of list.data) expect(Object.keys(wish)).toEqual(['name', 'avatar', 'text', 'at']);

    // Another guest (own browser session) cannot reach this recording.
    const other = await browser.newContext({ baseURL: info.project.use.baseURL });
    const guestB = await other.newPage();
    await newGuest(guestB, unique('Lain', info));
    expect((await guestB.request.get('/api/v1/me/memories/audio/media')).status()).toBe(404);
    expect((await guestB.request.get('/admin/memories/audio', { maxRedirects: 0 })).status()).toBe(302);
    await other.close();

    // Moderation: the couple hides it from the public list, then shows it again.
    const adminContext = await browser.newContext({ baseURL: info.project.use.baseURL });
    const admin = await adminContext.newPage();
    await devLogin(admin);
    await admin.goto('/admin/memories/text?q=' + encodeURIComponent(name));
    await admin.getByRole('button', { name: /^Sembunyikan dari Doa-doa Baik/ }).click();
    await expect(admin.getByRole('button', { name: /^Tampilkan lagi di Doa-doa Baik/ })).toBeVisible();
    const hidden = (await (await page.request.get('/api/v1/wishes')).json()) as { data: { text: string }[] };
    expect(hidden.data.find((w) => w.text === words)).toBeUndefined();
    await admin.getByRole('button', { name: /^Tampilkan lagi di Doa-doa Baik/ }).click();
    await expect(admin.getByRole('button', { name: /^Sembunyikan dari Doa-doa Baik/ })).toBeVisible();
    await adminContext.close();
    expect(errors).toEqual([]);
});

// iOS WebKit: getUserMedia fails with InvalidStateError while navigator.audioSession.type is a playback-only
// category. Chromium has no AudioSession API, so a faithful stand-in records every category change.
test('AudioSession iOS: play-and-record saat merekam, dipulihkan sesudahnya; izin ditolak, ulang & video', async ({ page }, info) => {
    test.skip(info.project.name !== 'game-memories-390', 'Perilaku iPhone: cukup ukuran HP.');
    test.setTimeout(150_000);
    const errors = watchErrors(page);
    await page.addInitScript(() => {
        const log: string[] = [];
        let type = 'auto';
        let denyNext = false;
        const session = { get type() { return type; }, set type(v: string) { type = v; log.push(v); }, state: 'inactive' };
        Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
        const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = (c) => {
            log.push('gUM@' + type);
            if (denyNext) { denyNext = false; return Promise.reject(new DOMException('denied', 'NotAllowedError')); }
            if (type === 'playback' || type === 'ambient' || type === 'transient' || type === 'transient-solo')
                return Promise.reject(new DOMException('AudioSession category is not compatible with audio capture.', 'InvalidStateError'));
            return native(c);
        };
        Object.assign(window, { __as: { log, deny: () => { denyNext = true; } } });
    });
    const as = () => page.evaluate(() => ({ type: navigator.audioSession!.type, log: (window as unknown as { __as: { log: string[] } }).__as.log.slice() }));
    const music = () => page.evaluate(() => (window as unknown as { WeddingMusic: { state(): { held: boolean; capture: boolean } } }).WeddingMusic.state());

    await atWishes(page, unique('AudioSession', info));
    expect((await as()).type).toBe('playback'); // set by the music engine on the first tap

    // 1. Voice note: capture category before getUserMedia; sound effects/music start cannot switch it back.
    await dialog(page).locator('.memory-card[data-kind="audio"] button').click();
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible();
    await page.evaluate(() => { const m = (window as unknown as { WeddingMusic: { start(): void; sfx(k: string): void } }).WeddingMusic; m.start(); m.sfx('click'); });
    expect((await as()).type).toBe('play-and-record');
    expect(await music()).toMatchObject({ held: true, capture: true });
    await dialog(page).getByRole('button', { name: 'Berhenti' }).click();
    await expect(dialog(page).getByRole('heading', { name: 'Pratinjau voice note' })).toBeVisible({ timeout: 15_000 });
    expect((await as()).type).toBe('playback'); // restored once the tracks stopped
    expect((await as()).log).toContain('gUM@play-and-record');
    expect((await as()).log).not.toContain('gUM@playback');

    // 2. Permission denied: category restored, the message carries the AudioSession diagnostics, retry works.
    await dialog(page).getByRole('button', { name: 'Rekam ulang' }).click();
    await page.evaluate(() => (window as unknown as { __as: { deny(): void } }).__as.deny());
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(dialog(page)).toContainText('Izin mikrofon belum diberikan.');
    await expect(dialog(page)).toContainText('audioSession=play-and-record');
    expect((await as()).type).toBe('playback');
    await dialog(page).getByRole('button', { name: 'Coba lagi' }).click();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible();
    expect((await as()).type).toBe('play-and-record');

    // 3. Backgrounding during capture stops the recording and restores the category.
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(dialog(page).locator('.memory-rec')).toBeHidden({ timeout: 15_000 });
    await expect.poll(async () => (await as()).type).toBe('playback');
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });

    // 4. Video, then cancel: same category handling; closing the station resumes the game & music state.
    await closeStation(page);
    await openStation(page, 'wishes');
    await dialog(page).locator('.memory-card[data-kind="video"] button').click();
    await dialog(page).getByRole('button', { name: 'Nyalakan kamera' }).click();
    await expect(dialog(page).locator('video')).toBeVisible();
    expect((await as()).type).toBe('play-and-record');
    await closeStation(page);
    await expect.poll(async () => (await as()).type).toBe('playback'); // restored asynchronously when the dialog closes
    expect(await music()).toMatchObject({ held: false, capture: false });
    expect(errors).toEqual([]);
});

test('respons revisi ucapan hilang: refresh lalu konfirmasi dengan kunci yang sama walau kuota habis', async ({ page }, info) => {
    const errors = watchErrors(page, [/memories\/text.*ERR_CONNECTION_RESET/, /Failed to load resource: net::ERR_CONNECTION_RESET/]);
    const name = unique('Revisi Ulang', info);
    await atWishes(page, name);
    const text = dialog(page).locator('.memory-card[data-kind="text"]');
    await text.getByRole('button', { name: 'Tulis ucapan' }).click();
    await page.fill('#memory-text', 'Ucapan pertama untuk kedua mempelai.');
    await dialog(page).locator('input[name="consent"]').check();
    await dialog(page).getByRole('button', { name: 'Kirim ucapan' }).click();
    await expect(dialog(page)).toContainText('Ucapanmu sudah diterima mempelai.');

    const attempts: string[] = [];
    let storedStatus: number | null = null;
    await page.route('**/api/v1/me/memories/text', async (route) => {
        const headers = { ...route.request().headers(), 'sec-fetch-site': 'same-origin' };
        attempts.push(route.request().headers()['idempotency-key']);
        if (attempts.length === 1) storedStatus = (await route.fetch({ headers })).status();
        await route.abort('connectionreset');
    });
    await text.getByRole('button', { name: 'Ubah ucapan' }).click();
    const revision = 'Revisi terakhir. Semoga selalu bahagia.';
    await page.fill('#memory-text', revision);
    await dialog(page).locator('input[name="consent"]').check();
    await dialog(page).getByRole('button', { name: 'Kirim revisi' }).click();
    await expect(dialog(page)).toContainText('Pengiriman belum terkonfirmasi.', { timeout: 15_000 });
    expect([200, 201]).toContain(storedStatus);
    expect(attempts).toHaveLength(3);
    expect(new Set(attempts).size).toBe(1);
    await page.unroute('**/api/v1/me/memories/text');

    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'wishes');
    await expect(text).toContainText('Kesempatan kirim sudah habis');
    await text.getByRole('button', { name: 'Lanjutkan draf' }).click();
    await expect(page.locator('#memory-text')).toHaveValue(revision);
    await dialog(page).locator('input[name="consent"]').check();
    const [retried] = await Promise.all([
        page.waitForRequest((request) => request.method() === 'PUT' && request.url().endsWith('/api/v1/me/memories/text')),
        dialog(page).getByRole('button', { name: 'Kirim lagi' }).click(),
    ]);
    expect(retried.headers()['idempotency-key']).toBe(attempts[0]);
    await expect(dialog(page)).toContainText('Ucapanmu sudah diterima mempelai.');
    await expect(text.getByRole('button')).toHaveCount(0);
    expect(facts(name)).toEqual([expect.objectContaining({ kind: 'text', used: 2, versions: 2 })]);
    expect(errors).toEqual([]);
});

type CaptureProbe = Window & {
    captureTracks: MediaStreamTrack[];
    gameHeld: boolean;
    musicHeld: boolean;
    WeddingGame: { pause: (on: boolean) => void };
    WeddingMusic: { hold: (on: boolean) => void; isMuted: () => boolean };
};

test('voice note: izin hanya saat merekam, berhenti otomatis 10 dtk, pratinjau, unggah, game & musik dipulihkan', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Suara', info);
    const requests: string[] = [];
    await page.exposeFunction('reportMediaRequest', (what: string) => requests.push(what));
    await page.addInitScript(() => {
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (constraints) => {
            (window as unknown as { reportMediaRequest: (s: string) => void }).reportMediaRequest(JSON.stringify(Object.keys(constraints ?? {})));
            const stream = await original(constraints);
            (window as unknown as CaptureProbe).captureTracks = stream.getTracks();
            return stream;
        };
    });
    await atWishes(page, name);
    expect(requests).toEqual([]); // nothing asked before the guest chooses to record
    const muted = await page.evaluate(() => {
        const probe = window as unknown as CaptureProbe;
        const originalPause = probe.WeddingGame.pause;
        const originalHold = probe.WeddingMusic.hold;
        probe.WeddingGame.pause = (on) => { probe.gameHeld = on; originalPause(on); };
        probe.WeddingMusic.hold = (on) => { probe.musicHeld = on; originalHold(on); };
        return probe.WeddingMusic.isMuted();
    });

    await dialog(page).locator('.memory-card[data-kind="audio"] button').click();
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible();
    const before = await page.evaluate(() => {
        const probe = window as unknown as CaptureProbe;
        return [probe.gameHeld, probe.musicHeld, ...probe.captureTracks.map((track) => track.readyState)];
    });
    expect(before).toEqual([true, true, 'live']);
    await page.waitForTimeout(1500);
    await shot(page, info, '33-voice-recorder');
    expect(requests).toEqual(['["audio"]']);
    // Auto-stop at the 10 s limit.
    await expect(dialog(page).getByRole('heading', { name: 'Pratinjau voice note' })).toBeVisible({ timeout: 15_000 });
    await shot(page, info, '34-voice-preview');
    const trackStates = await page.evaluate(() => (window as unknown as CaptureProbe).captureTracks.map((track) => track.readyState));
    expect(trackStates).toEqual(['ended']);

    await send(page, 'audio');
    await expect(dialog(page)).toContainText('Voice note kamu sudah diterima mempelai.', { timeout: 30_000 });
    const [audio] = facts(name);
    expect(audio.kind).toBe('audio');
    expect(audio.bytes).toBeLessThanOrEqual(100_000);
    expect(audio.duration).toBeLessThanOrEqual(10_000);
    expect(audio.duration).toBeGreaterThan(8_000);
    console.log(`voice-note ${info.project.name}: ${audio.mime} ${audio.bytes} B ${audio.duration} ms`);

    await closeStation(page);
    const after = await page.evaluate(() => {
        const probe = window as unknown as CaptureProbe;
        return [probe.gameHeld, probe.musicHeld, probe.WeddingMusic.isMuted()];
    });
    expect(after).toEqual([false, false, muted]);
    expect(errors).toEqual([]);
});

test('video: kamera depan, hitung mundur, berhenti otomatis 5 dtk, ukuran ≤ 500 KB, unggah dengan progres', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Video', info);
    await atWishes(page, name);

    await dialog(page).locator('.memory-card[data-kind="video"] button').click();
    await dialog(page).getByRole('button', { name: 'Nyalakan kamera' }).click();
    await expect(dialog(page).locator('video.memory-camera')).toBeVisible();
    await dialog(page).getByRole('button', { name: /Mulai rekam/ }).click();
    await expect(dialog(page).locator('.memory-countdown')).toBeVisible();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible({ timeout: 6000 });
    await page.waitForTimeout(1200);
    await shot(page, info, '35-camera-recorder');
    await expect(dialog(page).getByRole('heading', { name: 'Pratinjau video' })).toBeVisible({ timeout: 15_000 });
    await shot(page, info, '36-video-preview');

    await page.route('**/api/v1/me/memories/video', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500)); // slow network: progress stays visible
        await route.continue();
    });
    await send(page, 'video');
    await expect(dialog(page).locator('.memory-progress')).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: 'Mengunggah…' })).toBeDisabled();
    await shot(page, info, '37-upload-progress');
    await expect(dialog(page)).toContainText('Video kamu sudah diterima mempelai.', { timeout: 30_000 });

    const [video] = facts(name);
    expect(video.bytes).toBeLessThanOrEqual(500_000);
    expect(video.duration).toBeLessThanOrEqual(5_000);
    expect(video.width).toBeLessThanOrEqual(1280);
    console.log(`video ${info.project.name}: ${video.mime} ${video.bytes} B ${video.duration} ms ${video.width}x${video.height}`);
    // The active recording plays back from the server for its owner.
    await expect(dialog(page).locator('.memory-card[data-kind="video"] video.memory-player')).toHaveAttribute('src', /\/api\/v1\/me\/memories\/video\/media/);
    expect(errors).toEqual([]);
});

test('unggah gagal: draf IndexedDB bertahan setelah refresh, lalu terkirim sekali', async ({ page }, info) => {
    const errors = watchErrors(page, [/memories\/audio/, /ERR_INTERNET_DISCONNECTED/, /Failed to load resource/]);
    const name = unique('Draf', info);
    await atWishes(page, name);
    await record(page, 'audio', 2000);

    await page.route('**/api/v1/me/memories/audio', (route) => route.abort('internetdisconnected'));
    await send(page, 'audio');
    await expect(dialog(page)).toContainText('Draf tetap tersimpan di perangkat ini', { timeout: 20_000 });
    await shot(page, info, '38-upload-gagal');
    expect(facts(name)).toEqual([]);
    await page.unroute('**/api/v1/me/memories/audio');

    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'wishes');
    await expect(dialog(page).locator('.memory-card[data-kind="audio"]')).toContainText('Ada draf rekaman yang belum terkirim');
    await dialog(page).getByRole('button', { name: 'Lanjutkan draf' }).click();
    await expect(dialog(page)).toContainText('Draf rekaman dimuat dari perangkat ini.');
    await send(page, 'audio');
    await expect(dialog(page)).toContainText('Voice note kamu sudah diterima mempelai.', { timeout: 30_000 });
    expect(facts(name)).toEqual([expect.objectContaining({ kind: 'audio', used: 1, versions: 1 })]);
    // Draft removed only after the server confirmed.
    await closeStation(page);
    await openStation(page, 'wishes');
    await expect(dialog(page).locator('.memory-card[data-kind="audio"]')).not.toContainText('Ada draf');
    expect(errors).toEqual([]);
});

test('respons hilang setelah server menerima unggahan: dicoba ulang dengan kunci yang sama, tanpa duplikat', async ({ page }, info) => {
    const errors = watchErrors(page, [/memories\/audio/, /Failed to load resource/]);
    const name = unique('Hilang', info);
    await atWishes(page, name);
    await record(page, 'audio', 1500);

    let dropped = false;
    await page.route('**/api/v1/me/memories/audio', async (route) => {
        if (!dropped) {
            dropped = true;
            await route.fetch(); // the server stores the voice note…
            return route.abort('connectionreset'); // …but the answer is lost
        }
        return route.continue();
    });
    await send(page, 'audio');
    await expect(dialog(page)).toContainText('Voice note kamu sudah diterima mempelai.', { timeout: 30_000 });
    expect(dropped).toBe(true);
    expect(facts(name)).toEqual([expect.objectContaining({ kind: 'audio', used: 1, versions: 1 })]);
    expect(errors).toEqual([]);
});

test('izin mikrofon ditolak dan browser tanpa perekam: penjelasan ramah, ucapan tulisan tetap bisa', async ({ page }, info) => {
    // Reload di tengah pemuatan Doa-doa Baik membatalkan request-nya (bukan error yang dilihat tamu).
    const errors = watchErrors(page, [/\/api\/v1\/wishes\?page=\d+ net::ERR_ABORTED/]);
    // The first request is denied; after the guest allows it in the browser, "Coba lagi" records.
    await page.addInitScript(() => {
        const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        let asked = false;
        navigator.mediaDevices.getUserMedia = (c) => (asked ? native(c) : ((asked = true), Promise.reject(new DOMException('denied', 'NotAllowedError'))));
    });
    await atWishes(page, unique('Ditolak', info));
    await dialog(page).locator('.memory-card[data-kind="audio"] button').click();
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(dialog(page)).toContainText('Izin mikrofon belum diberikan.');
    await expect(dialog(page)).toContainText('tulis ucapan saja');
    await shot(page, info, '39-izin-ditolak');
    await dialog(page).getByRole('button', { name: 'Coba lagi' }).click();
    await expect(dialog(page).locator('.memory-rec')).toBeVisible();
    await page.waitForTimeout(1500); // a recording stopped at once is empty and never reaches the preview
    await dialog(page).getByRole('button', { name: 'Berhenti' }).click();
    await expect(dialog(page).getByRole('heading', { name: 'Pratinjau voice note' })).toBeVisible({ timeout: 15_000 });
    await dialog(page).getByRole('button', { name: 'Kembali' }).click();
    await expect(dialog(page).locator('.memory-card[data-kind="text"] button')).toBeEnabled();

    // In-app browsers without MediaRecorder get the "open in your browser" advice.
    await page.addInitScript(() => {
        delete (window as unknown as { MediaRecorder?: unknown }).MediaRecorder;
    });
    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'wishes');
    await dialog(page).locator('.memory-card[data-kind="video"] button').click();
    await expect(dialog(page)).toContainText('Buka undangan lewat Chrome atau Safari');
    expect(errors).toEqual([]);
});

test('izin mikrofon selesai sesudah dialog ditutup: track langsung dilepas tanpa memulai rekaman', async ({ page }, info) => {
    const errors = watchErrors(page);
    type PermissionProbe = Window & { releasePermission?: () => void; lateTracks?: MediaStreamTrack[] };
    await page.addInitScript(() => {
        const probe = window as PermissionProbe;
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (constraints) => {
            const stream = await original(constraints);
            probe.lateTracks = stream.getTracks();
            return new Promise((resolve) => { probe.releasePermission = () => resolve(stream); });
        };
    });
    const name = unique('Izin Terlambat', info);
    await atWishes(page, name);
    const audio = dialog(page).locator('.memory-card[data-kind="audio"]');
    await audio.getByRole('button').click();
    await dialog(page).getByRole('button', { name: 'Mulai merekam' }).click();
    await expect.poll(() => page.evaluate(() => !!(window as PermissionProbe).releasePermission)).toBe(true);
    await closeStation(page);
    await page.evaluate(() => (window as PermissionProbe).releasePermission?.());
    await expect.poll(() => page.evaluate(() => (window as PermissionProbe).lateTracks?.map((track) => track.readyState))).toEqual(['ended']);

    await openStation(page, 'wishes');
    await expect(audio).toBeVisible();
    await expect(audio).not.toContainText('Ada draf');
    await expect(dialog(page).locator('.memory-rec')).toHaveCount(0);
    expect(facts(name)).toEqual([]);
    expect(errors).toEqual([]);
});

test('draf rekaman tidak bocor ke profil lain di browser yang sama', async ({ page }, info) => {
    const errors = watchErrors(page);
    await atWishes(page, unique('Kakak', info));
    await record(page, 'audio', 1500); // draft saved, not sent
    await closeStation(page);

    page.once('dialog', (d) => d.accept());
    await page.click('#hud-player');
    await expect(page.locator('#profile-picker')).toBeVisible();
    await page.click('#new-profile-button');
    const adik = unique('Adik', info);
    await page.fill('#guest-name', adik);
    await submitGuestForm(page);
    await skipIntroIfShown(page);
    tinker(`App\\Models\\GuestProfile::where('display_name', '${adik}')->update(['stations_visited' => 4, 'game_started_at' => now()]);`);
    await page.reload();
    await skipFilm(page);
    await page.locator('.profile-option', { hasText: adik }).click();
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'wishes');
    await expect(dialog(page).locator('.memory-card[data-kind="audio"]')).not.toContainText('Ada draf');
    expect(errors).toEqual([]);
});
