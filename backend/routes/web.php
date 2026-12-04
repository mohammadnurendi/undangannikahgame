<?php

use App\Http\Controllers\Admin\AuditLogController;
use App\Http\Controllers\Admin\OverviewController;
use Illuminate\Support\Facades\Route;

// In production Nginx serves the static game at "/" and never forwards it here.
Route::redirect('/', '/admin');

Route::prefix('admin')->middleware(['auth', 'admin.secure'])->group(function () {
    Route::get('/', OverviewController::class)->name('dashboard');
    Route::get('audit-log', [AuditLogController::class, 'index'])->name('audit-log.index');
});

require __DIR__.'/settings.php';
