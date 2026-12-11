import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { inApp } from './container';

/** Collects page errors, failed requests and console errors (CSP violations are console errors). */
export function watchErrors(page: Page, allow: RegExp[] = []): string[] {
    const errors: string[] = [];
    // Cloudflare Turnstile (testing keys in dev) cancels its own internal blob: worker once the challenge is solved.
    const thirdParty = [/^failed: blob:https:\/\/challenges\.cloudflare\.com\/[0-9a-f-]+ net::ERR_ABORTED$/];
    const keep = (message: string) => {
        if (![...thirdParty, ...allow].some((pattern) => pattern.test(message))) errors.push(message);
    };
    page.on('pageerror', (e) => keep(e.message));
    page.on('requestfailed', (r) => keep(`failed: ${r.url()} ${r.failure()?.errorText ?? ''}`));
    page.on('console', (m) => {
        if (m.type() === 'error') keep(`console: ${m.text()}`);
    });

    return errors;
}

/** Buka Undangan → skip Kisah Kami → (new browser: skip the greeting that now comes before the form) → title screen. */
export async function skipFilm(page: Page): Promise<void> {
    const cover = page.locator('#open-invitation');
    if (await cover.isVisible()) await cover.click();
    await page.click('#film-skip');
    const greeting = page.locator('#intro-scene');
    await expect(page.locator('#welcome-screen:not([hidden]), #intro-scene:not([hidden])').first()).toBeVisible({ timeout: 15_000 });
    if (await greeting.isVisible()) await skipIntro(page);
    await expect(page.locator('#welcome-screen')).toBeVisible();
    await expect(page.locator('#guest-status')).toBeHidden();
}

export async function skipIntro(page: Page): Promise<void> {
    await page.click('#intro-skip');
    const enter = page.locator('#intro-enter');
    if (await enter.isVisible()) await enter.click();
    await expect(page.locator('#intro-scene')).toBeHidden();
}

/** Two-step title form: "Lanjut" (name) then "Mulai perjalanan" (character). */
export async function submitGuestForm(page: Page): Promise<void> {
    if (await page.locator('#avatar-step').isHidden()) await page.click('#start-button');
    await page.click('#start-button');
}

/** After "Mulai perjalanan": the greeting plays only when it was not already watched before the form in this tab. */
export async function skipIntroIfShown(page: Page): Promise<void> {
    await expect(page.locator('#game-root.is-playing, #intro-scene:not([hidden])').first()).toBeVisible({ timeout: 15_000 });
    if (await page.locator('#intro-scene').isVisible()) await skipIntro(page);
}

/** The garden accepts station taps once the entrance fade has finished (the welcome toast appears). */
export async function waitForPlay(page: Page): Promise<void> {
    await expect(page.locator('#toast')).toContainText('Wilujeng sumping', { timeout: 15_000 });
}

/** New guest from the title screen: film → form → greeting skipped → in the garden. */
export async function newGuest(page: Page, name: string, avatar: 'male' | 'female' = 'female'): Promise<void> {
    await page.goto('/');
    await skipFilm(page);
    await page.fill('#guest-name', name);
    await page.click('#start-button'); // Lanjut → pilih karakter
    await page.locator(`.avatar-option input[value="${avatar}"]`).check({ force: true });
    await page.click('#start-button'); // Mulai perjalanan
    // The greeting already played before the form in a fresh browser; an extra profile (picker → new) still gets it.
    await expect(page.locator('#game-root.is-playing, #intro-scene:not([hidden])').first()).toBeVisible({ timeout: 15_000 });
    if (await page.locator('#intro-scene').isVisible()) await skipIntro(page);
    await expect(page.locator('#game-root')).toHaveClass(/is-playing/);
    await waitForPlay(page);
}

export async function openStation(page: Page, id: string): Promise<void> {
    // The route bar is hidden on phone portrait (progress lives in the HUD); a DOM click works on every layout.
    await page.locator(`#journey-menu [data-station="${id}"]`).evaluate((el: HTMLElement) => el.click());
    await expect(page.locator('#station-dialog')).toHaveAttribute('open', '', { timeout: 20_000 });
}

export async function closeStation(page: Page): Promise<void> {
    await page.click('#dialog-close');
    await expect(page.locator('#station-dialog')).not.toHaveAttribute('open', '');
}

export async function submitRsvp(page: Page, status: 'attending' | 'not_attending' | 'undecided', partySize?: number): Promise<void> {
    await page.selectOption('#station-dialog select[name="status"]', status);
    if (partySize) await page.selectOption('#station-dialog select[name="partySize"]', String(partySize));
    await page.click('#station-dialog button[type="submit"]');
}

/** Runs PHP inside the Docker app container (local development only; never against production). */
export function tinker(php: string): string {
    return inApp(['php', 'artisan', 'tinker', '--execute', php]).toString('utf8').trim();
}

/** Removes guests created by these E2E tests (names start with "Uji E2E"); never demo or other data. */
export function cleanupE2eGuests(): void {
    tinker(
        "$ids = App\\Models\\GuestProfile::where('display_name', 'like', 'Uji E2E%')->pluck('browser_session_id')->unique();" +
            "$ids = App\\Models\\BrowserSession::whereIn('id', $ids)->where('is_demo', false)->whereDoesntHave('profiles', fn ($q) => $q->where('display_name', 'not like', 'Uji E2E%'))->pluck('id');" +
            "$p = App\\Models\\GuestProfile::whereIn('browser_session_id', $ids)->pluck('id');" +
            // Memory files first (rows cascade with the profiles).
            "Storage::disk(config('wedding.memories.disk'))->delete(DB::table('memory_versions as v')->join('memories as m', 'm.id', '=', 'v.memory_id')->whereIn('m.guest_profile_id', $p)->whereNotNull('v.storage_key')->pluck('v.storage_key')->all());" +
            // Gifts of these test guests (local test data only; the app itself never deletes gift history).
            "Storage::disk(config('wedding.memories.disk'))->delete(DB::table('gifts')->whereIn('guest_profile_id', $p)->whereNotNull('proof_key')->pluck('proof_key')->all());" +
            "DB::table('gift_events')->whereIn('gift_id', DB::table('gifts')->whereIn('guest_profile_id', $p)->select('id'))->delete();" +
            "DB::table('gifts')->whereIn('guest_profile_id', $p)->delete();" +
            "DB::table('rsvp_history')->whereIn('rsvp_id', DB::table('rsvps')->whereIn('guest_profile_id', $p)->select('id'))->delete();" +
            "DB::table('rsvps')->whereIn('guest_profile_id', $p)->delete();" +
            "DB::table('browser_sessions')->whereIn('id', $ids)->update(['active_profile_id' => null]);" +
            "DB::table('guest_profiles')->whereIn('id', $p)->delete();" +
            "DB::table('browser_sessions')->whereIn('id', $ids)->delete();" +
            "echo $ids->count();",
    );
}
