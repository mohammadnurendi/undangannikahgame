<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('guest_profiles', function (Blueprint $table) {
            // Current play-through. "Main ulang" starts the next run; earlier runs stay in station_visits.
            $table->unsignedSmallInteger('game_run')->default(1)->after('avatar');
            // Stations are visited strictly in order, so progress is a prefix: 0–6 stations of the current run.
            $table->unsignedTinyInteger('stations_visited')->default(0)->after('game_run')->index();
            $table->timestamp('intro_seen_at')->nullable()->after('stations_visited');
            $table->timestamp('game_started_at')->nullable()->after('intro_seen_at');
            // First time any run reached the last station (Pelaminan); never cleared by replay.
            $table->timestamp('game_completed_at')->nullable()->after('game_started_at')->index();
        });

        // Append-only record of the first visit to each station per run.
        Schema::create('station_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignUlid('guest_profile_id')->constrained('guest_profiles')->cascadeOnDelete();
            $table->unsignedSmallInteger('game_run');
            $table->string('station', 16);
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['guest_profile_id', 'game_run', 'station']);
            $table->index(['station', 'guest_profile_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('station_visits');
        Schema::table('guest_profiles', function (Blueprint $table) {
            $table->dropIndex(['stations_visited']);
            $table->dropIndex(['game_completed_at']);
            $table->dropColumn(['game_run', 'stations_visited', 'intro_seen_at', 'game_started_at', 'game_completed_at']);
        });
    }
};
