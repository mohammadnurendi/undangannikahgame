<?php

use App\Http\Controllers\Api\V1\GuestProfileController;
use App\Http\Controllers\Api\V1\GuestRsvpController;
use App\Http\Controllers\Api\V1\GuestSessionController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MeController;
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
            ->middleware([VerifyTurnstile::class, EnsureIdempotency::class])
            ->name('profiles.store');
        Route::post('profiles/{profile}/select', [GuestProfileController::class, 'select'])
            ->where('profile', '[0-9A-Za-z]{26}')
            ->name('profiles.select');
        Route::get('me', [MeController::class, 'show'])->name('me.show');
        Route::patch('me', [MeController::class, 'update'])->name('me.update');
        Route::get('me/rsvp', [GuestRsvpController::class, 'show'])->name('me.rsvp.show');
        Route::put('me/rsvp', [GuestRsvpController::class, 'update'])->middleware(EnsureIdempotency::class)->name('me.rsvp.update');
    });
});
