<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per profile and kind (text/audio/video): quota counter, in-flight reservation and admin flags.
        Schema::create('memories', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('guest_profile_id')->constrained('guest_profiles')->cascadeOnDelete();
            $table->enum('kind', ['text', 'audio', 'video']);
            $table->ulid('active_version_id')->nullable();
            // Successful submissions only; failed or rejected uploads never count.
            $table->unsignedTinyInteger('successful_count')->default(0);
            // At most one upload in flight per memory; its bytes count against the global quota until it ends.
            $table->string('pending_key', 64)->nullable();
            $table->unsignedInteger('pending_bytes')->default(0);
            $table->timestamp('pending_since')->nullable()->index();
            $table->timestamp('last_submitted_at')->nullable();
            // Shared admin flags (the couple and the developer see the same state); moderation is metadata only.
            $table->timestamp('read_at')->nullable();
            $table->timestamp('favorite_at')->nullable();
            $table->timestamp('flagged_at')->nullable();
            $table->timestamps();
            $table->unique(['guest_profile_id', 'kind']);
            $table->index(['kind', 'last_submitted_at']);
        });

        // Every successful submission; the replaced one keeps its metadata, its file is deleted after the swap.
        Schema::create('memory_versions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('memory_id')->constrained('memories')->cascadeOnDelete();
            $table->unsignedTinyInteger('version_no');
            $table->string('idempotency_key', 64);
            $table->text('body')->nullable(); // written wishes (plain text, never HTML)
            // Random internal key on the private disk; never derived from guest input.
            $table->string('storage_key', 120)->nullable()->unique();
            $table->string('mime', 40)->nullable();
            $table->string('container', 16)->nullable();
            $table->string('codecs', 40)->nullable();
            $table->unsignedInteger('bytes')->default(0);
            $table->unsignedInteger('duration_ms')->nullable();
            $table->unsignedSmallInteger('width')->nullable();
            $table->unsignedSmallInteger('height')->nullable();
            $table->char('sha256', 64)->nullable();
            $table->enum('status', ['active', 'replaced', 'deleted']);
            $table->timestamp('consent_at');
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['memory_id', 'version_no']);
            $table->unique(['memory_id', 'idempotency_key']);
            $table->index(['status', 'storage_key']);
        });

        Schema::create('memory_exports', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('kind', ['text', 'audio', 'video']);
            $table->json('scope'); // {"ids": [...]} or {"filters": {...}}
            $table->enum('status', ['queued', 'running', 'ready', 'failed', 'expired'])->index();
            $table->unsignedInteger('file_count')->default(0);
            $table->unsignedBigInteger('bytes')->default(0);
            $table->string('storage_key', 120)->nullable();
            $table->string('error', 200)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('memory_exports');
        Schema::dropIfExists('memory_versions');
        Schema::dropIfExists('memories');
    }
};
