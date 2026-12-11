<?php

use App\Http\Controllers\Api\V1\ContentController;
use App\Http\Controllers\Api\V1\GameProgressController;
use App\Http\Controllers\Api\V1\GiftWebhookController;
use App\Http\Controllers\Api\V1\GuestGiftController;
use App\Http\Controllers\Api\V1\GuestMemoryController;
use App\Http\Controllers\Api\V1\GuestProfileController;
use App\Http\Controllers\Api\V1\GuestRsvpController;
use App\Http\Controllers\Api\V1\GuestSessionController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\WishesController;
use App\Http\Middleware\EnsureIdempotency;
use App\Http\Middleware\VerifyTurnstile;
use Illuminate\Support\Facades\Route;

// Guest JSON API, mounted at /api/v1 (see bootstrap/app.php).
Route::name('api.v1.')->group(function () {
    Route::get('health', HealthController::class)->middleware('throttle:60,1')->name('health');

    Route::post('session', [GuestSessionController::class, 'store'])
        ->middleware(['throttle:guest-session', 'guest.csrf:origin'])
        ->name('session.store');

    Route::middleware(['auth:guest_session', 'throttle:guest-api', 'guest.csrf'])->group(function () {
        Route::get('profiles', [GuestProfileController::class, 'index'])->name('profiles.index');
        Route::post('profiles', [GuestProfileController::class, 'store'])
            // Idempotency first: replaying an already-created profile (lost response) needs no new challenge
            // and creates nothing; every request that can create a profile still passes Turnstile.
            ->middleware([EnsureIdempotency::class, VerifyTurnstile::class])
            ->name('profiles.store');
        Route::post('profiles/{profile}/select', [GuestProfileController::class, 'select'])
            ->where('profile', '[0-9A-Za-z]{26}')
            ->name('profiles.select');
        Route::get('me', [MeController::class, 'show'])->name('me.show');
        Route::patch('me', [MeController::class, 'update'])->name('me.update');
        Route::get('me/rsvp', [GuestRsvpController::class, 'show'])->name('me.rsvp.show');
        Route::put('me/rsvp', [GuestRsvpController::class, 'update'])->middleware(EnsureIdempotency::class)->name('me.rsvp.update');
        Route::get('me/progress', [GameProgressController::class, 'show'])->name('me.progress.show');
        Route::post('me/progress/visit', [GameProgressController::class, 'visit'])->name('me.progress.visit');
        Route::post('me/progress/intro', [GameProgressController::class, 'intro'])->name('me.progress.intro');
        Route::post('me/replay', [GameProgressController::class, 'replay'])->name('me.replay');

        Route::get('me/memories', [GuestMemoryController::class, 'index'])->name('me.memories.index');
        Route::put('me/memories/text', [GuestMemoryController::class, 'storeText'])->middleware('throttle:memory-upload')->name('me.memories.text');
        Route::post('me/memories/{kind}', [GuestMemoryController::class, 'storeMedia'])->whereIn('kind', ['audio', 'video'])
            ->middleware('throttle:memory-upload')->name('me.memories.media');
        Route::get('me/memories/{kind}/media', [GuestMemoryController::class, 'media'])->whereIn('kind', ['audio', 'video'])->name('me.memories.play');

        Route::get('me/gifts', [GuestGiftController::class, 'index'])->name('me.gifts.index');
        Route::get('me/gifts/qris', [GuestGiftController::class, 'qris'])->name('me.gifts.qris');
        Route::post('me/gifts', [GuestGiftController::class, 'storeGateway'])->middleware('throttle:gift-create')->name('me.gifts.store');
        Route::get('me/gifts/{gift}', [GuestGiftController::class, 'show'])->where('gift', '[0-9A-Za-z]{26}')->name('me.gifts.show');
        Route::post('me/manual-gifts', [GuestGiftController::class, 'storeManual'])->middleware('throttle:gift-create')->name('me.manual-gifts.store');
    });

    // Published invitation content (public, no session); drafts only with an admin preview cookie.
    Route::middleware('throttle:content')->group(function () {
        Route::get('content/published.js', [ContentController::class, 'script'])->name('content.script');
        Route::get('content/assets/{asset}', [ContentController::class, 'asset'])->where('asset', '[0-9a-zA-Z]{26}')->name('content.asset');
        Route::get('content/preview/exit', [ContentController::class, 'exitPreview'])->name('content.preview.exit');
        Route::get('wishes', [WishesController::class, 'index'])->name('wishes.index');
    });

    // Server-to-server provider notifications: no guest session or CSRF; signature-verified in the controller.
    Route::post('webhooks/{provider}', GiftWebhookController::class)->whereIn('provider', ['mock', 'midtrans'])
        ->middleware('throttle:gift-webhook')->name('webhooks.gift');
});
