<?php

use App\Http\Controllers\Admin\AuditLogController;
use App\Http\Controllers\Admin\GuestBlockController;
use App\Http\Controllers\Admin\GuestController;
use App\Http\Controllers\Admin\MemoryController;
use App\Http\Controllers\Admin\OverviewController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\RsvpController;
use App\Http\Controllers\Admin\WeddingSettingsController;
use App\Http\Controllers\Auth\DevLoginController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Models\AuditLog;
use App\Models\BrowserSession;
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
    Route::post('memories/item/{memory}/{flag}', [MemoryController::class, 'flag'])->whereIn('flag', ['read', 'favorite', 'flagged'])->can('update', Memory::class)->name('memories.flag');
    Route::post('memories/read', [MemoryController::class, 'markRead'])->can('update', Memory::class)->name('memories.read');

    Route::get('wedding-settings', [WeddingSettingsController::class, 'edit'])->can('viewAny', WeddingSetting::class)->name('wedding-settings.edit');
    Route::put('wedding-settings', [WeddingSettingsController::class, 'update'])->can('update', WeddingSetting::class)->name('wedding-settings.update');

    Route::get('audit-log', [AuditLogController::class, 'index'])->can('viewAny', AuditLog::class)->name('audit-log.index');
    Route::get('reports', [ReportController::class, 'index'])->can('export', GuestProfile::class)->name('reports.index');

    // Bulk personal data leaves the system here: recent password confirmation + audit entry.
    Route::middleware(RequirePassword::class)->prefix('exports')->name('exports.')->group(function () {
        Route::get('guests', [GuestController::class, 'export'])->can('export', GuestProfile::class)->name('guests');
        Route::get('rsvps', [RsvpController::class, 'export'])->can('export', Rsvp::class)->name('rsvps');
        Route::get('attendance-summary', [RsvpController::class, 'summaryExport'])->can('export', Rsvp::class)->name('attendance-summary');
        Route::get('audit-log', [AuditLogController::class, 'export'])->can('export', AuditLog::class)->name('audit-log');
        Route::get('memories-text', [MemoryController::class, 'textExport'])->can('export', Memory::class)->name('memories-text');
        Route::post('memories/{kind}', [MemoryController::class, 'exportStore'])->whereIn('kind', MemoryExport::KINDS)->can('export', Memory::class)->name('memories.store');
        // After the password confirmation the browser returns here with GET: send the admin back to the list.
        Route::get('memories/{kind}', fn (string $kind) => redirect()->route('memories.index', $kind === 'all' ? 'text' : $kind))
            ->whereIn('kind', MemoryExport::KINDS)->can('export', Memory::class)->name('memories.confirmed');
        Route::get('memories/zip/{export}', [MemoryController::class, 'exportDownload'])->can('export', Memory::class)->name('memories.download');
    });
});

require __DIR__.'/settings.php';
