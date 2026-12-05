import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { devLogin } from '../support/admin';
import { newGuest, openStation, skipFilm, tinker, waitForPlay, watchErrors } from '../support/game';

// Pos Amplop against the real API with the local MOCK gateway (GIFT_PROVIDER=mock): no money moves and no
// Midtrans call is made. Requires an approved recipient account; one test account is created if none exists.

const dialog = (page: Page) => page.locator('#station-dialog');
const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
const unique = (label: string, info: TestInfo) => `Uji E2E Amplop ${label} ${info.project.name.replace('game-gift-', '')} ${Date.now() % 100000}`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

type GiftFacts = { id: string; status: string; amount: number; anonymous: boolean; source: string; events: number; order: string | null }[];

function gifts(name: string): GiftFacts {
    return JSON.parse(
        tinker(
            `$p = App\\Models\\GuestProfile::where('display_name', '${name}')->firstOrFail();` +
                `echo json_encode(App\\Models\\Gift::where('guest_profile_id', $p->id)->orderBy('created_at')->get()->map(fn ($g) => [` +
                `'id' => $g->id, 'status' => $g->status, 'amount' => $g->amount, 'anonymous' => $g->anonymous, 'source' => $g->source,` +
                `'events' => $g->events()->count(), 'order' => $g->provider_order_id])->values());`,
        ),
    );
}

let createdAccount: string | null = null;

test.beforeAll(() => {
    expect(tinker("echo config('wedding.gifts.provider');"), 'run the dev stack with GIFT_PROVIDER=mock').toBe('mock');
    const created = tinker(
        "if (App\\Models\\RecipientAccountChange::current()) { echo ''; } else { $u = App\\Models\\User::firstOrFail();" +
            "$c = (new App\\Models\\RecipientAccountChange)->forceFill(['bank_name' => 'Bank Uji E2E', 'account_number' => '0012345678', 'account_holder' => 'Rekening Uji E2E'," +
            "'status' => 'approved', 'proposed_by' => $u->id, 'decided_by' => $u->id, 'decided_at' => now()]); $c->save(); echo $c->id; }",
    );
    createdAccount = created || null;
});

test.afterAll(() => {
    if (createdAccount) {
        tinker(`App\\Models\\RecipientAccountChange::whereKey(${Number(createdAccount)})->delete();`);
    }
});

/** New guest who already passed stations 1–3 (server state set directly), resumed at Pos Amplop. */
async function atGift(page: Page, name: string): Promise<void> {
    await newGuest(page, name);
    tinker(`App\\Models\\GuestProfile::where('display_name', '${name}')->update(['stations_visited' => 3, 'game_started_at' => now()]);`);
    await page.reload();
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'gift');
    await expect(dialog(page).getByText('Nominal hadiah')).toBeVisible();
}

test('QRIS mode uji: checkout simulasi, kembali ke game, status dari server; webhook palsu & duplikat', async ({ page, request }, info) => {
    const errors = watchErrors(page);
    const name = unique('QRIS', info);
    await atGift(page, name);
    await expect(dialog(page)).toContainText('MODE UJI');
    await shot(page, info, '40-pos-amplop');

    // Validation before anything is sent.
    await dialog(page).getByRole('button', { name: 'Bayar dengan QRIS' }).click();
    await expect(dialog(page).locator('#amplop-amount-error')).toHaveText('Pilih atau isi nominal hadiah.');
    expect(gifts(name)).toHaveLength(0);

    await dialog(page).locator('.amplop-chip', { hasText: 'Rp100.000' }).click();
    // A double tap creates a single checkout (button locks, Idempotency-Key on the request).
    await dialog(page).getByRole('button', { name: 'Bayar dengan QRIS' }).dblclick();
    await expect(page).toHaveURL(/\/mock-checkout\/JB-/);
    await expect(page.getByText('MODE UJI · tidak ada uang sungguhan')).toBeVisible();
    await shot(page, info, '41-checkout-simulasi');
    expect(gifts(name)).toHaveLength(1);

    // Forged notification over real HTTP: refused, nothing changes.
    const order = gifts(name)[0].order!;
    const forged = await request.post('/api/v1/webhooks/mock', { data: { order_id: order, status: 'paid' }, headers: { 'X-Mock-Signature': 'f'.repeat(64) } });
    expect(forged.status()).toBe(401);
    expect(gifts(name)[0].status).toBe('pending');

    await page.getByRole('button', { name: 'Bayar (simulasi berhasil)' }).click();
    // Back in the game: no film, URL cleaned, the station reopens and asks the server.
    await expect(page.locator('#welcome-screen')).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
    await page.click('#continue-button');
    await expect(dialog(page)).toHaveAttribute('open', '', { timeout: 20_000 });
    await expect(dialog(page).locator('.amplop-receipt')).toContainText('Rp100.000');
    await expect(dialog(page).locator('.amplop-receipt')).toContainText('Diterima — terima kasih!');
    await expect(dialog(page)).toContainText('mode uji, bukan uang sungguhan');
    await shot(page, info, '42-status-berhasil');

    // Duplicate delivery of one signed notification (real HTTP): processed once.
    const signed = JSON.parse(
        tinker(`$n = app(App\\Gift\\MockProvider::class)->simulate('${order}', 'paid'); echo json_encode($n);`),
    ) as { body: string; signature: string };
    for (let i = 0; i < 2; i++) {
        const response = await request.post('/api/v1/webhooks/mock', { data: signed.body, headers: { 'Content-Type': 'application/json', 'X-Mock-Signature': signed.signature } });
        expect(response.status()).toBe(200);
    }
    const [gift] = gifts(name);
    expect(gift.status).toBe('paid');
    expect(gift.events).toBe(3); // created, provider_status (paid), one notification event for the duplicate pair
    expect(errors).toEqual([]);
});

test('QRIS mode uji: pembayaran gagal dan checkout kedaluwarsa', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Gagal', info);
    await atGift(page, name);

    await page.fill('#amplop-other', '75000');
    await expect(page.locator('#amplop-other')).toHaveValue('75.000');
    await dialog(page).getByRole('button', { name: 'Bayar dengan QRIS' }).click();
    await page.getByRole('button', { name: 'Simulasikan gagal' }).click();
    await page.click('#continue-button');
    await expect(dialog(page).locator('.amplop-receipt')).toContainText('Tidak berhasil', { timeout: 20_000 });
    await shot(page, info, '43-status-gagal');

    // Second attempt, abandoned at the checkout page; the scheduler expires it after the checkout window.
    await dialog(page).getByRole('button', { name: 'Kembali ke Amplop' }).click();
    await dialog(page).locator('.amplop-chip', { hasText: 'Rp50.000' }).click();
    await dialog(page).getByRole('button', { name: 'Bayar dengan QRIS' }).click();
    await expect(page).toHaveURL(/\/mock-checkout\//);
    const pending = gifts(name).find((g) => g.status === 'pending')!;
    tinker(`App\\Models\\Gift::whereKey('${pending.id}')->update(['created_at' => now()->subMinutes(70), 'expires_at' => now()->subMinutes(10)]);`);
    tinker("Artisan::call('wedding:gifts-sync'); echo Artisan::output();");
    expect(gifts(name).map((g) => g.status).sort()).toEqual(['expired', 'failed']);

    // Guest abandons the checkout and opens the invitation again: the station first shows that gift's status.
    await page.goto('/');
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'gift');
    await expect(dialog(page).locator('.amplop-receipt')).toContainText('Waktu pembayaran habis');
    await dialog(page).getByRole('button', { name: 'Kembali ke Amplop' }).click();
    await expect(dialog(page).locator('.amplop-history')).toContainText('Waktu pembayaran habis');
    await expect(dialog(page).locator('.amplop-history')).toContainText('Tidak berhasil');
    await shot(page, info, '44-riwayat');
    expect(errors).toEqual([]);
});

test('transfer bank anonim: konfirmasi + bukti, review admin, anonim tidak bocor', async ({ page }, info) => {
    const errors = watchErrors(page);
    const name = unique('Transfer', info);
    await atGift(page, name);

    await dialog(page).locator('.amplop-chip', { hasText: 'Rp200.000' }).click();
    await page.locator('#amplop-anon').check();
    await dialog(page).getByRole('button', { name: 'Transfer bank' }).click();
    await expect(dialog(page).locator('.bank-card .bank-number')).toBeVisible();
    await expect(dialog(page)).toContainText('Transfer Rp200.000');
    await shot(page, info, '45-transfer-bank');

    await page.fill('#amplop-sender', 'Pengirim Rahasia E2E');
    await page.fill('#amplop-ref', 'BCA 1234');
    await page.locator('#amplop-proof').setInputFiles({ name: 'bukti.png', mimeType: 'image/png', buffer: PNG });
    await dialog(page).getByRole('button', { name: 'Kirim konfirmasi' }).click();
    await expect(dialog(page).locator('.amplop-receipt')).toContainText('Menunggu dicocokkan');
    await expect(dialog(page)).toContainText('mencocokkannya dengan mutasi rekening');
    await shot(page, info, '46-konfirmasi-terkirim');
    const [claim] = gifts(name);
    expect([claim.source, claim.status, claim.anonymous, claim.amount]).toEqual(['manual', 'pending', true, 200_000]);
    expect(errors).toEqual([]);

    if (!info.project.name.endsWith('desktop')) return;

    // Admin: anonymous in the list (no name), verification needs the bank-statement check.
    await devLogin(page);
    await page.goto(`/admin/gifts?q=${encodeURIComponent(name)}`);
    await expect(page.getByText('Tidak ada hadiah yang cocok dengan filter')).toBeVisible();
    await page.goto(`/admin/gifts/${claim.id}`);
    await expect(page.getByText('Pengirim Rahasia E2E')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Tampilkan untuk rekonsiliasi' })).toBeVisible();
    await page.getByRole('button', { name: 'Verifikasi transfer' }).click();
    await expect(page.getByText('Centang bahwa dana sudah dicocokkan dengan mutasi rekening.')).toBeVisible();
    await page.getByLabel(/Saya sudah mencocokkan nominal/).check();
    await page.getByRole('button', { name: 'Verifikasi transfer' }).click();
    await expect(page.getByText('Transfer diverifikasi dan dihitung sebagai hadiah diterima.')).toBeVisible();
    await shot(page, info, '47-admin-verifikasi');
    expect(gifts(name)[0].status).toBe('paid');

    // Guest sees the outcome.
    await page.goto('/');
    await skipFilm(page);
    await page.click('#continue-button');
    await waitForPlay(page);
    await openStation(page, 'gift');
    await expect(dialog(page).locator('.amplop-history')).toContainText('Diterima — terima kasih!');
});

// Review HP: real touch taps (not a mouse click) on the box and on the label toggle "Kirim sebagai anonim".
test('checkbox anonim bisa dicentang & dibatalkan dengan ketukan pada kotak maupun label', async ({ page }, info) => {
    test.skip(!info.project.use.hasTouch, 'touch only');
    await atGift(page, unique('Ketuk', info));
    const box = page.locator('#amplop-anon');
    const label = page.locator('label.amplop-check');
    await box.scrollIntoViewIfNeeded();
    await box.tap();
    await expect(box).toBeChecked();
    await box.tap();
    await expect(box).not.toBeChecked();
    await label.locator('strong').tap();
    await expect(box).toBeChecked();
    await label.locator('small').tap();
    await expect(box).not.toBeChecked();
});
