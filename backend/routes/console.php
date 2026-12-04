<?php

use App\Models\IdempotencyKey;
use Illuminate\Support\Facades\Schedule;

// Remove expired idempotency records (24 h TTL). Never touches guest data.
Schedule::command('model:prune', ['--model' => [IdempotencyKey::class]])->daily()->onOneServer();
