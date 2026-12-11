import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { newGuest, openStation, skipFilm, tinker, waitForPlay, watchErrors } from '../support/game';

// Phase 6.1 media: two background tracks by stage, gallery video holding the music, click SFX.
// Published content is intercepted with synthetic WAV media, so no private/copyrighted file is needed.

function wav(seconds: number, hz: number): Buffer {
    const rate = 8000, n = rate * seconds, data = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 3000), i * 2);
    const head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
    head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
    head.write('data', 36); head.writeUInt32LE(data.length, 40);
    return Buffer.concat([head, data]);
}

type MusicState = { track: 'intro' | 'game' | null; playing: boolean; muted: boolean; held: boolean; synth: boolean; lastSfx: number; gain: number | null; bus: number | null };
const music = (page: Page) => page.evaluate(() => (window as unknown as { WeddingMusic: { state(): MusicState } }).WeddingMusic.state());
// Number of <audio> BGM elements actually playing right now (must never exceed 1).
const playingBgm = (page: Page) => page.evaluate(() => ((window as unknown as { __bgm: HTMLAudioElement[] }).__bgm || []).filter((a) => !a.paused).length);

async function withMedia(page: Page): Promise<string[]> {
    const fetched: string[] = [];
    const sounds: Record<string, Buffer> = { 'one.wav': wav(6, 440), 'two.wav': wav(6, 660), 'video.wav': wav(4, 520) };
    await page.route('**/e2e-media/*', (route) => {
        const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
        fetched.push(name);
        return sounds[name] ? route.fulfill({ body: sounds[name], contentType: 'audio/wav' }) : route.fulfill({ status: 404 });
    });
    await page.route('**/api/v1/content/published.js', (route) =>
        route.fulfill({
            contentType: 'text/javascript',
            body: `window.WEDDING_CONTENT=${JSON.stringify({
                preview: false,
                music: { src: '/e2e-media/one.wav', gameSrc: '/e2e-media/two.wav', volume: 0.5, gameVolume: 1 },
                gallery: [],
                galleryVideo: { src: '/e2e-media/video.wav', poster: null, caption: 'Video uji E2E' },
            })};`,
        }),
    );
    await page.addInitScript(() => {
        const Native = window.Audio;
        const list: HTMLAudioElement[] = ((window as unknown as { __bgm: HTMLAudioElement[] }).__bgm = []);
        window.Audio = function (src?: string) { const a = new Native(src); list.push(a); return a; } as unknown as typeof Audio;
    });
    return fetched;
}

test.describe('browser yang mengizinkan autoplay', () => {
  test('autoplay diizinkan: Musik 1 berbunyi ≤ 1 detik sejak halaman dibuka, tanpa ketukan', async ({ playwright }, info) => {
    // Browser sendiri dengan kebijakan autoplay longgar (seperti Chrome untuk situs yang sering dikunjungi).
    const browser = await playwright.chromium.launch({ channel: info.project.use.channel, args: ['--autoplay-policy=no-user-gesture-required'] });
    const page = await (await browser.newContext({ baseURL: info.project.use.baseURL })).newPage();
    await withMedia(page);
    // First moment the BGM element actually advances (audible), since navigation start. 'playing' does not
    // propagate from an Audio() that is not in the DOM, so sample the element list every 10 ms.
    await page.addInitScript(() => {
        const w = window as unknown as { __firstPlaying?: number; __bgm?: HTMLAudioElement[] };
        const timer = setInterval(() => {
            if ((w.__bgm || []).some((a) => !a.paused && a.currentTime > 0)) { w.__firstPlaying = performance.now(); clearInterval(timer); }
        }, 10);
    });
    await page.goto('/');
    await expect.poll(() => music(page), { timeout: 5_000 }).toMatchObject({ track: 'intro', playing: true, synth: false });
    const at = await page.evaluate(() => (window as unknown as { __firstPlaying: number }).__firstPlaying);
    console.log(`musik-1 playing at ${Math.round(at)} ms`);
    expect(at).toBeLessThan(1_000);
    expect(await music(page)).toMatchObject({ gain: 0.5 });
    await expect.poll(async () => (await music(page)).bus, { timeout: 500 }).toBeCloseTo(1, 1); // tanpa fade-in panjang
    await browser.close();
  });
});

test('dua musik latar: track 1 sampai sambutan, track 2 di game, tanpa tumpang tindih; video menahan musik', async ({ page }) => {
    const errors = watchErrors(page);
    const fetched = await withMedia(page);

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Owner 2026-12-11 (ADR-058): Musik 1 diunduh & dicoba diputar sejak halaman dibuka; Musik 2 belum.
    expect(fetched, 'Musik 1 dimuat sejak awal, Musik 2 belum').toEqual(['one.wav']);

    await skipFilm(page); // ketukan pertama = izin suara
    await expect.poll(() => music(page)).toMatchObject({ track: 'intro', playing: true, synth: false });
    expect(fetched).not.toContain('two.wav');
    // Volume per track dari CMS; bus musik tetap 1 (tidak ikut volume mood gamelan) di semua tahap.
    await expect.poll(async () => (await music(page)).gain).toBe(0.5);
    await expect.poll(async () => (await music(page)).bus).toBeCloseTo(1, 1);

    const name = `Uji E2E Musik ${Date.now() % 100000}`;
    await newGuest(page, name);
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true, synth: false });
    await expect.poll(() => playingBgm(page)).toBe(1);
    await expect.poll(async () => (await music(page)).gain).toBeCloseTo(1, 2);
    await expect.poll(async () => (await music(page)).bus).toBeCloseTo(1, 1);
    expect(fetched.filter((name) => name === 'two.wav').length).toBeGreaterThan(0);

    // Mute/unmute: track sama, dilanjutkan dari posisinya (tidak restart).
    await page.locator('.js-sound-toggle:visible').first().click();
    await expect.poll(() => music(page)).toMatchObject({ muted: true, playing: false });
    const at = await page.evaluate(() => (window as unknown as { __bgm: HTMLAudioElement[] }).__bgm.at(-1)!.currentTime);
    await page.locator('.js-sound-toggle:visible').first().click();
    await expect.poll(() => music(page)).toMatchObject({ muted: false, track: 'game', playing: true });
    expect(await page.evaluate(() => (window as unknown as { __bgm: HTMLAudioElement[] }).__bgm.at(-1)!.currentTime)).toBeGreaterThanOrEqual(at);

    // Galeri: video tidak diunduh sebelum Play; saat diputar musik ditahan, sesudahnya lanjut.
    // Pengunjung kembali yang langsung melanjutkan: track 2 dimulai saat masuk game (Galeri = pos 02).
    tinker(`DB::table('guest_profiles')->where('display_name', '${name}')->update(['stations_visited' => 1]);`);
    await page.reload();
    await skipFilm(page);
    await expect.poll(() => music(page)).toMatchObject({ track: 'intro', playing: true });
    await page.click('#continue-button');
    await waitForPlay(page);
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true });
    await expect.poll(() => playingBgm(page)).toBe(1);
    await openStation(page, 'gallery');
    const video = page.locator('#station-dialog video.gallery-video');
    await expect(video).toHaveAttribute('preload', 'none');
    expect(fetched).not.toContain('video.wav');
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(() => music(page)).toMatchObject({ held: true });
    await expect.poll(() => playingBgm(page)).toBe(0);
    await video.evaluate((v: HTMLVideoElement) => v.pause());
    await expect.poll(() => music(page)).toMatchObject({ held: false, track: 'game', playing: true });
    // Menutup dialog saat video berputar juga melepas tahanan musik.
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(() => music(page)).toMatchObject({ held: true });
    await page.click('#dialog-close');
    await expect.poll(() => music(page)).toMatchObject({ held: false, playing: true });
    await expect.poll(() => playingBgm(page)).toBe(1);

    // Tahap sambutan (dipakai juga oleh "Putar ulang sambutan"): track 1, lalu kembali ke track 2 saat masuk game.
    await page.evaluate(() => (window as unknown as { WeddingMusic: { setMood(m: string): void } }).WeddingMusic.setMood('sambutan'));
    await expect.poll(() => music(page)).toMatchObject({ track: 'intro', playing: true });
    await page.evaluate(() => (window as unknown as { WeddingMusic: { setMood(m: string): void } }).WeddingMusic.setMood('game'));
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true });
    await expect.poll(() => playingBgm(page)).toBe(1);
    expect(errors).toEqual([]);
});

test('kebijakan autoplay ketat (iOS/WebView): musik mulai pada sentuhan pertama, Musik 2 tetap berbunyi, mati hanya per kunjungan', async ({ page, context }) => {
    // Tiruan WebKit: play() hanya boleh di dalam gestur, atau pada elemen yang pernah diputar lewat gestur.
    await page.addInitScript(() => {
        let gesture = false;
        ['pointerup', 'touchend', 'click', 'keydown'].forEach((type) => document.addEventListener(type, () => { gesture = true; setTimeout(() => { gesture = false; }, 0); }, true));
        const blessed = new WeakSet<HTMLMediaElement>(), play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
            if (gesture) blessed.add(this);
            return blessed.has(this) ? play.call(this) : Promise.reject(new DOMException('gesture required', 'NotAllowedError'));
        };
    });
    const fetched = await withMedia(page);
    // Reload sesaat setelah menutup pos RSVP membatalkan GET /me/rsvp yang masih berjalan (wajar).
    const errors = watchErrors(page, [/me\/rsvp net::ERR_ABORTED/]);

    await newGuest(page, `Uji E2E Autoplay ${Date.now() % 100000}`); // ketukan pertama = "Lewati" film
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true, synth: false });
    expect(fetched).toContain('two.wav');
    expect(await page.evaluate(() => (window as unknown as { __bgm: HTMLAudioElement[] }).__bgm.length), 'satu elemen BGM untuk kedua track').toBe(1);
    await expect.poll(() => playingBgm(page)).toBe(1);
    await expect(page.locator('.game-hud .js-sound-toggle .sound-state')).toHaveText('nyala');

    // Pindah pos tidak menyalakan lagi musik yang sudah dimatikan; pilihan bertahan selama kunjungan (reload).
    await page.locator('.js-sound-toggle:visible').first().click();
    await expect.poll(() => music(page)).toMatchObject({ muted: true, playing: false });
    await openStation(page, 'rsvp');
    await page.click('#dialog-close');
    expect(await music(page)).toMatchObject({ muted: true, playing: false });
    await page.reload();
    await skipFilm(page);
    expect(await music(page)).toMatchObject({ muted: true, playing: false });

    // Kunjungan baru (tab/sesi baru): musik kembali nyala secara default.
    const fresh = await context.browser()!.newContext({ baseURL: test.info().project.use.baseURL });
    const other = await fresh.newPage();
    await withMedia(other);
    await other.goto('/');
    await skipFilm(other);
    await expect.poll(() => music(other)).toMatchObject({ muted: false, track: 'intro', playing: true });
    await fresh.close();
    expect(errors).toEqual([]);
});

test('berkas musik gagal dimuat: gamelan bawaan menggantikan, game tetap jalan', async ({ page }) => {
    await page.route('**/api/v1/content/published.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: 'window.WEDDING_CONTENT={"preview":false,"music":{"src":"/e2e-media/hilang.mp3","gameSrc":""}};' }),
    );
    await page.route('**/e2e-media/*', (route) => route.fulfill({ status: 404 }));
    await page.goto('/');
    await skipFilm(page);
    await expect.poll(() => music(page)).toMatchObject({ track: null, synth: true });
    await expect(page.locator('#welcome-screen')).toBeVisible();
});

test('klik tombol membunyikan efek suara klik', async ({ page }) => {
    await page.goto('/');
    await skipFilm(page);
    const last = async () => (await music(page)).lastSfx;
    await page.waitForTimeout(300);
    const before = await last();
    await page.locator('#guest-name').click();
    expect(await last(), 'kolom teks tidak berbunyi').toBe(before);
    await page.fill('#guest-name', 'Uji SFX');
    await page.click('#start-button'); // Lanjut → pilih karakter
    await page.waitForTimeout(300);
    const beforeAvatar = await last();
    await page.locator('.avatar-option').nth(1).click();
    await expect.poll(last).toBeGreaterThan(beforeAvatar);
});

// Local review with the media actually PUBLISHED on this server (no interception). Skipped when none is published.
test('konten terpublikasi: dua lagu asli, 16 foto, video MP4 asli, jeda saat video & rekaman', async ({ page }) => {
    test.setTimeout(150_000);
    const script = await (await page.request.get('/api/v1/content/published.js')).text();
    const content = JSON.parse(script.slice(script.indexOf('{'), script.lastIndexOf('}') + 1)) as {
        music?: { src: string; gameSrc: string; volume?: number; gameVolume?: number }; gallery?: unknown[]; galleryVideo?: { src: string } | null;
    };
    test.skip(!content.music?.src || !content.music?.gameSrc, 'Belum ada dua musik yang dipublikasikan di server ini.');
    await page.addInitScript(() => {
        const Native = window.Audio;
        const list: HTMLAudioElement[] = ((window as unknown as { __bgm: HTMLAudioElement[] }).__bgm = []);
        window.Audio = function (src?: string) { const a = new Native(src); list.push(a); return a; } as unknown as typeof Audio;
    });
    const current = () => page.evaluate(() => {
        const a = (window as unknown as { __bgm: HTMLAudioElement[] }).__bgm.at(-1)!;
        return { src: new URL(a.src).pathname, duration: Math.round(a.duration), time: a.currentTime, loop: a.loop };
    });

    await page.goto('/');
    await skipFilm(page);
    await expect.poll(() => music(page)).toMatchObject({ track: 'intro', playing: true, synth: false });
    await expect.poll(async () => (await current()).duration).toBe(66);
    expect(await current()).toMatchObject({ src: content.music!.src, loop: true });
    await expect.poll(async () => (await music(page)).gain).toBeCloseTo(content.music!.volume ?? 1, 2);
    await expect.poll(async () => (await music(page)).bus).toBeCloseTo(1, 1);

    const name = `Uji E2E Media Live ${Date.now() % 100000}`;
    await newGuest(page, name);
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true, synth: false });
    await expect.poll(async () => (await current()).duration).toBe(99);
    const game = await current();
    expect(game).toMatchObject({ src: content.music!.gameSrc, loop: true });
    expect(game.time, 'Musik 2 mulai dari awal').toBeLessThan(8);
    await expect.poll(async () => (await music(page)).gain).toBeCloseTo(content.music!.gameVolume ?? 1, 2);
    await expect.poll(async () => (await music(page)).bus).toBeCloseTo(1, 1);
    await expect.poll(() => playingBgm(page)).toBe(1);

    tinker(`DB::table('guest_profiles')->where('display_name', '${name}')->update(['stations_visited' => 4]);`);
    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await expect.poll(() => music(page)).toMatchObject({ track: 'game', playing: true });

    await openStation(page, 'gallery');
    await expect(page.locator('#station-dialog img.gallery-image')).toHaveCount(16);
    const video = page.locator('#station-dialog video.gallery-video');
    await expect(video).toHaveAttribute('poster', /\/api\/v1\/content\/assets\//);
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(1);
    expect(await music(page)).toMatchObject({ held: true });
    expect(await playingBgm(page)).toBe(0);
    await page.click('#dialog-close');
    await expect.poll(() => music(page)).toMatchObject({ held: false, track: 'game', playing: true });

    await openStation(page, 'wishes');
    await page.locator('#station-dialog .memory-card[data-kind="audio"] button').click();
    await page.locator('#station-dialog').getByRole('button', { name: 'Mulai merekam' }).click();
    await expect(page.locator('#station-dialog .memory-rec')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => music(page)).toMatchObject({ held: true });
    expect(await playingBgm(page)).toBe(0);
    await page.locator('#station-dialog').getByRole('button', { name: 'Berhenti' }).click();
    await page.click('#dialog-close');
    await expect.poll(() => music(page)).toMatchObject({ held: false, track: 'game', playing: true });
    await expect.poll(() => playingBgm(page)).toBe(1);
});

// Review HP: holding the arrow pads never leaves the character walking, and only the game controls block
// selection / the long-press menu (the rest of the page, e.g. account numbers, stays selectable).
test('kualitas adaptif: dunia memakai lebih sedikit piksel saat frame lambat, teks tetap tajam, kecepatan tidak bergantung FPS', async ({ browser }, info) => {
    test.setTimeout(150_000);
    const context = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await newGuest(page, `Uji E2E Resolusi ${Date.now() % 100000}`);
    const ratio = (sel: string) => page.locator(sel).evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth);
    // Walking speed in world units per real second, from the game's own position (left first, then back right: no guard wall).
    const speed = async (dir: 'left' | 'right') => {
        const t0 = await page.evaluate((d) => {
            document.getElementById('move-' + d)!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true }));
            return { t: performance.now(), x: (window as unknown as { WeddingGame: { debug(): { x: number } } }).WeddingGame.debug().x };
        }, dir);
        await page.waitForTimeout(1200);
        const t1 = await page.evaluate(() => {
            window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true }));
            return { t: performance.now(), x: (window as unknown as { WeddingGame: { debug(): { x: number } } }).WeddingGame.debug().x };
        });
        return Math.abs(t1.x - t0.x) / ((t1.t - t0.t) / 1000);
    };
    // Skala awal tidak diasumsikan: perangkat/container lambat sudah bisa turun tingkat sebelum langkah ini.
    const normal = await speed('left');

    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 }); // a weak phone
    await expect.poll(() => ratio('#scene'), { timeout: 40_000 }).toBeLessThan(1.9);
    expect(await ratio('.scene-ui')).toBe(2); // names & speech bubbles stay at full resolution
    const slow = await speed('right');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`kecepatan jalan: normal ${normal.toFixed(0)} u/dtk, CPU 20× ${slow.toFixed(0)} u/dtk; skala ${await ratio('#scene')}`);
    expect(normal).toBeGreaterThan(285 * 0.8);
    expect(slow).toBeGreaterThan(normal * 0.75);
    expect(slow).toBeLessThan(normal * 1.3);
    expect(await ratio('#scene')).toBeGreaterThanOrEqual(0.6);
    await expect(page.locator('#game-root')).toHaveClass(/is-playing/);
    await context.close();
});

test('kontrol arah: berhenti saat jari dilepas di mana pun; tanpa seleksi & menu tekan-lama khusus kontrol', async ({ page }) => {
    await newGuest(page, `Uji E2E Kontrol ${Date.now() % 100000}`);
    const fire = (selector: string, type: string, id: number) =>
        page.evaluate(([s, t, i]) => {
            const target = s === 'window' ? window : document.querySelector(s as string)!;
            target.dispatchEvent(new PointerEvent(t as string, { pointerId: i as number, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
        }, [selector, type, id] as const);
    const right = page.locator('#move-right');

    await fire('#move-right', 'pointerdown', 41);
    await expect(right).toHaveClass(/is-held/);
    await fire('window', 'pointerup', 41); // finger lifted outside the button
    await expect(right).not.toHaveClass(/is-held/);
    await fire('#move-right', 'pointerdown', 42);
    await fire('window', 'pointercancel', 42); // long-press menu / system gesture interrupted the touch
    await expect(right).not.toHaveClass(/is-held/);

    const prevented = (selector: string) => page.evaluate((s) => {
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        document.querySelector(s)!.dispatchEvent(event);
        return event.defaultPrevented;
    }, selector);
    expect(await prevented('#move-right')).toBe(true);
    expect(await prevented('#guest-name') ?? false).toBe(false);
    expect(await right.evaluate((el) => getComputedStyle(el).userSelect)).toBe('none');
    expect(await page.evaluate(() => getComputedStyle(document.body).userSelect)).not.toBe('none');
});
