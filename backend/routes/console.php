<?php

use App\Models\IdempotencyKey;
use Illuminate\Support\Facades\Schedule;

// Remove expired idempotency records (24 h TTL). Never touches guest data.
Schedule::command('model:prune', ['--model' => [IdempotencyKey::class]])->daily()->onOneServer();

// Recover interrupted uploads/exports and remove temp, orphan, replaced and expired files (never active media).
Schedule::command('wedding:memories-cleanup')->everyTenMinutes()->withoutOverlapping()->onOneServer();

// Safety net for lost payment notifications (no-op when no gateway is configured).
Schedule::command('wedding:gifts-sync')->everyFiveMinutes()->withoutOverlapping()->onOneServer();
