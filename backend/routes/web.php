<?php

use App\Content\ContentSchema;
use App\Http\Controllers\Admin\AuditLogController;
use App\Http\Controllers\Admin\ContentController;
use App\Http\Controllers\Admin\GiftController;
use App\Http\Controllers\Admin\GiftEventController;
use App\Http\Controllers\Admin\GuestBlockController;
use App\Http\Controllers\Admin\GuestController;
use App\Http\Controllers\Admin\MemoryController;
use App\Http\Controllers\Admin\OverviewController;
use App\Http\Controllers\Admin\PayoutController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\RsvpController;
use App\Http\Controllers\Admin\WeddingSettingsController;
use App\Http\Controllers\Auth\DevLoginController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\MockCheckoutController;
use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\ContentSection;
use App\Models\Gift;
use App\Models\GuestProfile;
use App\Models\Memory;
use App\Models\MemoryExport;
use App\Models\Rsvp;
use App\Models\WeddingSetting;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

// In production Nginx serves the static game at "/" and never forwards it here.
Route::redirect('/', '/admin');

// Admin sign-in with Google (whitelisted accounts only). The callback is protected by the OAuth state.
Route::prefix('admin/auth/google')->name('google.')->middleware('throttle:google-login')->group(function () {
    Route::get('redirect', [GoogleAuthController::class, 'redirect'])->name('redirect');
    Route::get('callback', [GoogleAuthController::class, 'callback'])->name('callback');
    Route::get('confirm', [GoogleAuthController::class, 'confirm'])->middleware('auth')->name('confirm');
});

// Local-only test login (never registered outside APP_ENV=local with WEDDING_DEV_LOGIN=true).
if (DevLoginController::available()) {
    Route::post('admin/dev-login', [DevLoginController::class, 'store'])->middleware(['guest', 'throttle:6,1'])->name('dev-login');
    Route::post('admin/dev-login/confirm', [DevLoginController::class, 'confirm'])->middleware(['auth', 'throttle:6,1'])->name('dev-login.confirm');
}

// Fake gateway checkout for local development and E2E (404 unless GIFT_PROVIDER=mock outside production).
Route::get('mock-checkout/{order}', [MockCheckoutController::class, 'show'])->where('order', 'JB-[0-9A-Z]{26}')->name('mock-checkout.show');
Route::post('mock-checkout/{order}', [MockCheckoutController::class, 'store'])->where('order', 'JB-[0-9A-Z]{26}')
    ->middleware('throttle:30,1')->name('mock-checkout.store');

Route::prefix('admin')->middleware(['auth', 'admin.secure'])->group(function () {
    Route::get('/', OverviewController::class)->can('viewAny', GuestProfile::class)->name('dashboard');

    Route::get('guests', [GuestController::class, 'index'])->can('viewAny', GuestProfile::class)->name('guests.index');
    Route::get('guests/{profile}', [GuestController::class, 'show'])->can('view', GuestProfile::class)->name('guests.show');
    Route::post('guests/{profile}/block', [GuestBlockController::class, 'blockProfile'])->can('block', GuestProfile::class)->name('guests.block');
    Route::delete('guests/{profile}/block', [GuestBlockController::class, 'unblockProfile'])->can('block', GuestProfile::class)->name('guests.unblock');
    Route::put('guests/{profile}/rsvp', [RsvpController::class, 'update'])->can('update', Rsvp::class)->name('guests.rsvp.update');
    Route::post('sessions/{session}/block', [GuestBlockController::class, 'blockSession'])->can('block', BrowserSession::class)->name('sessions.block');
    Route::delete('sessions/{session}/block', [GuestBlockController::class, 'unblockSession'])->can('block', BrowserSession::class)->name('sessions.unblock');

    Route::get('rsvps', [RsvpController::class, 'index'])->can('viewAny', Rsvp::class)->name('rsvps.index');

    Route::get('memories/{kind}', [MemoryController::class, 'index'])->whereIn('kind', Memory::KINDS)->can('viewAny', Memory::class)->name('memories.index');
    Route::get('memories/item/{memory}/media', [MemoryController::class, 'media'])->can('view', Memory::class)->name('memories.media');
    Route::post('memories/item/{memory}/{flag}', [MemoryController::class, 'flag'])->whereIn('flag', ['read', 'favorite', 'flagged', 'hidden'])->can('update', Memory::class)->name('memories.flag');
    Route::post('memories/read', [MemoryController::class, 'markRead'])->can('update', Memory::class)->name('memories.read');

    Route::get('wedding-settings', [WeddingSettingsController::class, 'edit'])->can('viewAny', WeddingSetting::class)->name('wedding-settings.edit');
    Route::put('wedding-settings', [WeddingSettingsController::class, 'update'])->can('update', WeddingSetting::class)->name('wedding-settings.update');

    Route::get('gifts', [GiftController::class, 'index'])->can('viewAny', Gift::class)->name('gifts.index');
    Route::post('gifts/cash', [GiftController::class, 'storeCash'])->can('update', Gift::class)->name('gifts.cash');
    Route::get('gifts/{gift}', [GiftController::class, 'show'])->can('view', Gift::class)->name('gifts.show');
    Route::get('gifts/{gift}/proof', [GiftController::class, 'proof'])->can('view', Gift::class)->name('gifts.proof');
    Route::post('gifts/{gift}/review', [GiftController::class, 'review'])->can('update', Gift::class)->name('gifts.review');
    Route::post('gifts/{gift}/correct', [GiftController::class, 'correct'])->can('update', Gift::class)->name('gifts.correct');
    Route::get('gift-events', GiftEventController::class)->can('viewAny', Gift::class)->name('gift-events.index');
    Route::get('payouts', [PayoutController::class, 'index'])->can('viewAny', Gift::class)->name('payouts.index');
    Route::post('payouts', [PayoutController::class, 'store'])->can('update', Gift::class)->name('payouts.store');
    Route::post('payouts/{payout}/void', [PayoutController::class, 'void'])->can('update', Gift::class)->name('payouts.void');
    Route::post('recipient-accounts/{change}/cancel', [PayoutController::class, 'cancelAccount'])->can('update', Gift::class)->name('recipient-accounts.cancel');

    // Where gift money goes, and who a gift came from, need a fresh re-authentication (5 minutes).
    Route::middleware(RequirePassword::using('password.confirm', 300))->group(function () {
        Route::get('gifts/{gift}/reveal', [GiftController::class, 'reveal'])->can('view', Gift::class)->name('gifts.reveal');
        Route::post('recipient-accounts', [PayoutController::class, 'proposeAccount'])->can('update', Gift::class)->name('recipient-accounts.store');
        Route::post('recipient-accounts/{change}/{decision}', [PayoutController::class, 'decideAccount'])->whereIn('decision', ['approve', 'reject'])
            ->can('approveRecipient', Gift::class)->name('recipient-accounts.decide');
        // After the confirmation the browser returns with GET: back to the page.
        Route::get('recipient-accounts/{any?}', fn () => redirect()->route('payouts.index'))->where('any', '.*')->can('viewAny', Gift::class);
    });

    Route::prefix('content')->name('content.')->group(function () {
        $sections = array_keys(ContentSchema::SECTIONS);
        Route::get('preview', [ContentController::class, 'preview'])->can('viewAny', ContentSection::class)->name('preview');
        Route::get('{section}', [ContentController::class, 'edit'])->whereIn('section', $sections)->can('viewAny', ContentSection::class)->name('edit');
        Route::put('{section}/draft', [ContentController::class, 'saveDraft'])->whereIn('section', $sections)->can('update', ContentSection::class)->name('draft');
        Route::delete('{section}/draft', [ContentController::class, 'discard'])->whereIn('section', $sections)->can('update', ContentSection::class)->name('discard');
        Route::post('{section}/publish', [ContentController::class, 'publish'])->whereIn('section', $sections)->can('update', ContentSection::class)->name('publish');
        Route::post('{section}/revisions/{revision}/restore', [ContentController::class, 'restore'])->whereIn('section', $sections)
            ->can('update', ContentSection::class)->name('restore');
    });
    Route::post('content-assets', [ContentController::class, 'upload'])->middleware('throttle:content-upload')->can('update', ContentSection::class)->name('content-assets.store');
    Route::get('content-assets/{asset}', [ContentController::class, 'asset'])->can('viewAny', ContentSection::class)->name('content-assets.show');

    Route::get('audit-log', [AuditLogController::class, 'index'])->can('viewAny', AuditLog::class)->name('audit-log.index');
    Route::get('reports', [ReportController::class, 'index'])->can('export', GuestProfile::class)->name('reports.index');

    // Bulk personal data leaves the system here: recent password confirmation + audit entry.
    Route::middleware(RequirePassword::class)->prefix('exports')->name('exports.')->group(function () {
        Route::get('guests', [GuestController::class, 'export'])->can('export', GuestProfile::class)->name('guests');
        Route::get('rsvps', [RsvpController::class, 'export'])->can('export', Rsvp::class)->name('rsvps');
        Route::get('attendance-summary', [RsvpController::class, 'summaryExport'])->can('export', Rsvp::class)->name('attendance-summary');
        Route::get('audit-log', [AuditLogController::class, 'export'])->can('export', AuditLog::class)->name('audit-log');
        Route::get('gifts', [GiftController::class, 'export'])->can('export', Gift::class)->name('gifts');
        Route::get('memories-text', [MemoryController::class, 'textExport'])->can('export', Memory::class)->name('memories-text');
        Route::post('memories/{kind}', [MemoryController::class, 'exportStore'])->whereIn('kind', MemoryExport::KINDS)->can('export', Memory::class)->name('memories.store');
        // After the password confirmation the browser returns here with GET: send the admin back to the list.
        Route::get('memories/{kind}', fn (string $kind) => redirect()->route('memories.index', $kind === 'all' ? 'text' : $kind))
            ->whereIn('kind', MemoryExport::KINDS)->can('export', Memory::class)->name('memories.confirmed');
        Route::get('memories/zip/{export}', [MemoryController::class, 'exportDownload'])->can('export', Memory::class)->name('memories.download');
    });
});

require __DIR__.'/settings.php';
