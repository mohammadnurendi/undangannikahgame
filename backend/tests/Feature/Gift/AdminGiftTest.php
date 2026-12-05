<?php

namespace Tests\Feature\Gift;

use App\Models\AuditLog;
use App\Models\Gift;
use App\Models\GuestProfile;
use App\Models\PayoutRecord;
use App\Models\RecipientAccountChange;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminGiftTest extends TestCase
{
    use GiftTestHelpers, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(config('wedding.memories.disk'));
        config(['wedding.gifts.provider' => 'mock']);
    }

    /** A pending manual claim made through the real guest API. */
    private function claim(string $name, bool $anonymous, int $amount = 200_000, bool $proof = false): Gift
    {
        if (RecipientAccountChange::current() === null) {
            $this->approveAccount();
        }
        $guest = $this->giftGuest($name);
        $this->asGuest($guest)->withHeaders(['Idempotency-Key' => 'claim-'.md5($name), 'Accept' => 'application/json'])
            ->post('/api/v1/me/manual-gifts', ['amount' => (string) $amount, 'anonymous' => $anonymous ? '1' : '0', 'senderName' => "Pengirim {$name}",
                'reference' => 'REF-'.$name, ...($proof ? ['proof' => $this->proof(base64_decode(self::PNG))] : [])])->assertCreated();
        $this->app['auth']->forgetGuards();
        $this->flushHeaders(); // the next request is an admin browser request, not the guest's JSON call

        return Gift::where('sender_name', "Pengirim {$name}")->sole();
    }

    private function confirmedMinutesAgo(int $minutes): void
    {
        $this->withSession(['auth.password_confirmed_at' => now()->subMinutes($minutes)->getTimestamp()]);
    }

    public function test_list_summary_separates_real_and_test_money_and_hides_anonymous_identity(): void
    {
        $named = $this->claim('Sari', false, 100_000);
        $hidden = $this->claim('Rahasia', true, 300_000);
        $this->startCheckout($this->giftGuest('Uji Online'), 50_000)->assertCreated();
        $this->mockNotify(Gift::where('source', 'gateway')->sole(), 'paid')->assertOk();
        $admin = $this->actingAsAdmin();
        $this->post('/admin/gifts/cash', ['amount' => 500_000, 'senderName' => 'Om Tunai', 'anonymous' => false])->assertSessionHasNoErrors();

        $this->get('/admin/gifts')->assertOk()->assertInertia(fn ($page) => $page->component('gifts/index')
            ->where('summary.real.verifiedGross', 500_000)->where('summary.real.pendingCount', 2)->where('summary.real.pendingAmount', 400_000)
            ->where('summary.test.paidGross', 50_000)->where('summary.needsReview', 2)
            ->where('gifts.data', fn ($rows) => collect($rows)->firstWhere('id', $hidden->id)['displayName'] === null
                && collect($rows)->firstWhere('id', $hidden->id)['senderName'] === null
                && collect($rows)->firstWhere('id', $hidden->id)['profileId'] === null
                && collect($rows)->firstWhere('id', $named->id)['displayName'] === 'Sari'));

        // Anonymous gifts cannot be found by name or sender; reference search still works for reconciliation.
        $this->get('/admin/gifts?q=Rahasia')->assertInertia(fn ($page) => $page->where('gifts.total', 0));
        $this->get('/admin/gifts?q=Sari')->assertInertia(fn ($page) => $page->where('gifts.total', 1));
        $this->get('/admin/gifts?q=REF-Rahasia')->assertInertia(fn ($page) => $page->where('gifts.total', 1));
        $this->get('/admin/gifts?money=test')->assertInertia(fn ($page) => $page->where('gifts.total', 1));

        $csv = $this->get('/admin/exports/gifts')->assertOk()->streamedContent();
        $this->assertStringContainsString('Anonim', $csv);
        $this->assertStringContainsString('uji (bukan uang sungguhan)', $csv);
        $this->assertStringNotContainsString('Rahasia,', $csv);
        $this->assertStringNotContainsString('Pengirim Rahasia', $csv);
        $this->assertStringNotContainsString('REF-Rahasia', $csv);
        $this->assertSame(1, AuditLog::where('action', 'admin.export')->where('actor_id', (string) $admin->id)->count());

        // Guest detail never lists the anonymous gift.
        $profile = GuestProfile::where('display_name', 'Rahasia')->sole();
        $this->get("/admin/guests/{$profile->id}")->assertInertia(fn ($page) => $page->where('gifts', []));
        $this->get("/admin/guests/{$named->guest_profile_id}")->assertInertia(fn ($page) => $page->where('gifts.0.amount', 100_000));
    }

    public function test_revealing_an_anonymous_gift_needs_fresh_reauthentication_and_is_audited(): void
    {
        $gift = $this->claim('Rahasia', true, 300_000, proof: true);
        $admin = $this->actingAsAdmin();

        $this->get("/admin/gifts/{$gift->id}")->assertInertia(fn ($page) => $page->where('revealed', false)
            ->where('gift.displayName', null)->where('gift.senderName', null)->where('proofUrl', null));
        $this->get("/admin/gifts/{$gift->id}/proof")->assertNotFound();

        $this->confirmedMinutesAgo(10);
        $this->get("/admin/gifts/{$gift->id}/reveal")->assertRedirect(route('password.confirm'));
        $this->assertSame(0, AuditLog::where('action', 'admin.gift_identity_revealed')->count());

        $this->confirmedMinutesAgo(1);
        $this->get("/admin/gifts/{$gift->id}/reveal")->assertRedirect("/admin/gifts/{$gift->id}");
        $this->get("/admin/gifts/{$gift->id}")->assertInertia(fn ($page) => $page->where('revealed', true)
            ->where('gift.senderName', 'Pengirim Rahasia')->where('proofUrl', route('gifts.proof', $gift)));
        $proof = $this->get("/admin/gifts/{$gift->id}/proof")->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertStringContainsString('no-store', (string) $proof->headers->get('Cache-Control'));
        $this->assertSame(1, AuditLog::where('action', 'admin.gift_identity_revealed')->count());
        $this->assertSame(1, AuditLog::where('action', 'admin.gift_proof_viewed')->count());

        $this->travel(11)->minutes();
        $this->actingAsAdmin($admin);
        $this->get("/admin/gifts/{$gift->id}")->assertInertia(fn ($page) => $page->where('revealed', false));
    }

    public function test_manual_review_requires_bank_statement_check_and_reason(): void
    {
        $verify = $this->claim('Verif', false);
        $reject = $this->claim('Tolak', false);
        $this->actingAsAdmin();

        $this->post("/admin/gifts/{$verify->id}/review", ['decision' => 'verify'])->assertSessionHasErrors('statementChecked');
        $this->post("/admin/gifts/{$reject->id}/review", ['decision' => 'reject'])->assertSessionHasErrors('note');
        $this->assertSame(['pending', 'pending'], [$verify->refresh()->status, $reject->refresh()->status]);

        $this->post("/admin/gifts/{$verify->id}/review", ['decision' => 'verify', 'statementChecked' => '1'])->assertSessionHasNoErrors();
        $this->post("/admin/gifts/{$reject->id}/review", ['decision' => 'reject', 'note' => 'Tidak ada di mutasi'])->assertSessionHasNoErrors();
        $this->assertSame(['paid', 'rejected'], [$verify->refresh()->status, $reject->refresh()->status]);

        // Second decision on the same claim (e.g. another admin's stale tab) is refused.
        $this->post("/admin/gifts/{$verify->id}/review", ['decision' => 'reject', 'note' => 'telat'])->assertSessionHasErrors('gift');
        $this->assertSame('paid', $verify->refresh()->status);
    }

    public function test_cash_and_correction_keep_history(): void
    {
        $this->actingAsAdmin();
        $this->post('/admin/gifts/cash', ['amount' => '1500.5', 'anonymous' => false])->assertSessionHasErrors('amount');
        $this->post('/admin/gifts/cash', ['amount' => 100_000_001, 'anonymous' => false])->assertSessionHasErrors('amount');
        $this->post('/admin/gifts/cash', ['amount' => 250_000, 'anonymous' => true, 'note' => 'Kotak amplop'])->assertSessionHasNoErrors();
        $cash = Gift::sole();

        $this->post("/admin/gifts/{$cash->id}/correct", ['reason' => 'x'])->assertSessionHasErrors('reason');
        $response = $this->post("/admin/gifts/{$cash->id}/correct", ['reason' => 'Salah hitung, seharusnya 200 ribu', 'replacementAmount' => 200_000]);
        $replacement = Gift::where('status', 'paid')->sole();
        $response->assertRedirect("/admin/gifts/{$replacement->id}");
        $this->assertSame(['reversed', 200_000, true], [$cash->refresh()->status, $replacement->amount, $replacement->anonymous]);
        $this->assertSame(2, Gift::count());

        $this->post("/admin/gifts/{$cash->id}/correct", ['reason' => 'Koreksi kedua'])->assertSessionHasErrors('gift');
    }

    public function test_recipient_account_needs_another_owner_and_fresh_reauthentication(): void
    {
        $rifqi = User::factory()->withTwoFactor()->create(['role' => 'owner', 'name' => 'Rifqi']);
        $nadzhifah = User::factory()->withTwoFactor()->create(['role' => 'owner', 'name' => 'Nadzhifah']);
        $developer = User::factory()->withTwoFactor()->create(['role' => 'developer', 'name' => 'Dev']);
        $account = ['bankName' => 'Bank Uji', 'accountNumber' => '0123 4567-89', 'accountHolder' => 'Nadzhifah Uji'];

        $this->actingAsAdmin($developer);
        $this->confirmedMinutesAgo(10);
        $this->post('/admin/recipient-accounts', $account)->assertRedirect(route('password.confirm'));
        $this->confirmedMinutesAgo(1);
        $this->post('/admin/recipient-accounts', [...$account, 'accountNumber' => 'abc'])->assertSessionHasErrors('accountNumber');
        $this->post('/admin/recipient-accounts', $account)->assertRedirect('/admin/payouts');
        $change = RecipientAccountChange::sole();
        $this->assertSame(['pending', '0123456789'], [$change->status, $change->account_number]);
        $this->post('/admin/recipient-accounts', $account)->assertSessionHasErrors('accountNumber'); // one pending at a time

        // Pending is not shown to guests; the developer cannot approve.
        $guest = $this->giftGuest();
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.manual.account', null);
        $this->actingAsAdmin($developer);
        $this->post("/admin/recipient-accounts/{$change->id}/approve")->assertForbidden();

        $this->actingAsAdmin($rifqi);
        $this->confirmedMinutesAgo(10);
        $this->post("/admin/recipient-accounts/{$change->id}/approve")->assertRedirect(route('password.confirm'));
        $this->confirmedMinutesAgo(0);
        $this->post("/admin/recipient-accounts/{$change->id}/approve")->assertRedirect('/admin/payouts');
        $this->assertSame(['approved', $rifqi->id], [$change->refresh()->status, $change->decided_by]);
        $this->asGuest($guest)->getJson('/api/v1/me/gifts')->assertJsonPath('data.manual.account.accountNumber', '0123456789');

        // An owner cannot approve their own proposal; the old account is superseded, not deleted.
        $this->actingAsAdmin($rifqi);
        $this->post('/admin/recipient-accounts', [...$account, 'accountNumber' => '999988887777'])->assertSessionHasNoErrors();
        $second = RecipientAccountChange::where('status', 'pending')->sole();
        $this->post("/admin/recipient-accounts/{$second->id}/approve")->assertSessionHasErrors('decision');
        $this->actingAsAdmin($nadzhifah);
        $this->post("/admin/recipient-accounts/{$second->id}/approve")->assertSessionHasNoErrors();
        $this->assertSame(['superseded', 'approved'], [$change->refresh()->status, $second->refresh()->status]);

        $audit = AuditLog::where('action', 'admin.recipient_approved')->latest('id')->firstOrFail();
        $this->assertSame(['bank' => 'Bank Uji', 'account' => '…7777'], $audit->metadata);
        $this->assertStringNotContainsString('999988887777', (string) json_encode(AuditLog::pluck('metadata')));
    }

    public function test_payouts_are_recorded_voided_with_reason_and_reconciled(): void
    {
        $this->startCheckout($this->giftGuest(), 200_000)->assertCreated();
        $gift = Gift::sole();
        $this->mockNotify($gift, 'paid')->assertOk();
        $gift->forceFill(['environment' => 'sandbox'])->save(); // reconciliation groups by environment
        $this->actingAsAdmin();

        $this->post('/admin/payouts', ['environment' => 'sandbox', 'amount' => 190_000, 'fee' => 1_400, 'receivedOn' => now()->addDays(2)->toDateString(), 'reference' => 'STL-1'])
            ->assertSessionHasErrors('receivedOn');
        $this->post('/admin/payouts', ['environment' => 'sandbox', 'amount' => 190_000, 'fee' => 1_400, 'receivedOn' => now()->toDateString(), 'reference' => 'STL-1'])
            ->assertSessionHasNoErrors();
        $this->get('/admin/payouts')->assertOk()->assertInertia(fn ($page) => $page->component('gifts/payouts')
            ->where('reconciliation.1.gross', 200_000)->where('reconciliation.1.paidOut', 190_000)->where('reconciliation.1.unaccounted', 8_600));

        $payout = PayoutRecord::sole();
        $this->post("/admin/payouts/{$payout->id}/void", ['reason' => ''])->assertSessionHasErrors('reason');
        $this->post("/admin/payouts/{$payout->id}/void", ['reason' => 'Salah input referensi'])->assertSessionHasNoErrors();
        $this->post("/admin/payouts/{$payout->id}/void", ['reason' => 'Batal lagi dong'])->assertSessionHasErrors('reason');
        $this->assertNotNull($payout->refresh()->voided_at);
        $this->get('/admin/payouts')->assertInertia(fn ($page) => $page->where('reconciliation.1.paidOut', 0));
        $this->get('/admin/gift-events')->assertOk()->assertInertia(fn ($page) => $page->component('gifts/events')->where('events.total', 2));
    }

    public function test_signed_out_users_cannot_reach_finance_pages(): void
    {
        foreach (['/admin/gifts', '/admin/payouts', '/admin/gift-events', '/admin/exports/gifts'] as $url) {
            $this->get($url)->assertRedirect('/admin/login');
        }
    }
}
