<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('browser_sessions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            // SHA-256 of the opaque cookie token; the raw token is never stored.
            $table->char('token_hash', 64)->unique();
            // Counts every profile ever created in this session; never decremented (quota is not refundable).
            $table->unsignedTinyInteger('profiles_created')->default(0);
            $table->ulid('active_profile_id')->nullable();
            $table->timestamp('last_seen_at');
            $table->timestamp('expires_at')->index();
            $table->timestamp('blocked_at')->nullable();
            $table->timestamps();
        });

        Schema::create('guest_profiles', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('browser_session_id')->constrained('browser_sessions')->restrictOnDelete();
            $table->string('display_name', 60);
            $table->enum('avatar', ['male', 'female']);
            $table->timestamps();
            $table->index(['browser_session_id', 'created_at']);
            $table->index('created_at');
        });

        Schema::table('browser_sessions', function (Blueprint $table) {
            $table->foreign('active_profile_id')->references('id')->on('guest_profiles')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('browser_sessions', function (Blueprint $table) {
            $table->dropForeign(['active_profile_id']);
        });
        Schema::dropIfExists('guest_profiles');
        Schema::dropIfExists('browser_sessions');
    }
};
