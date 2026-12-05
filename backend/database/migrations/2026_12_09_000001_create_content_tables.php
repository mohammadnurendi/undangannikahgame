<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Uploaded invitation assets (gallery photos, profile photos, greeting/music audio). Public only while
        // referenced by published content (or to an admin / valid preview).
        Schema::create('content_assets', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->enum('kind', ['image', 'audio']);
            $table->string('storage_key', 120)->unique();
            $table->string('mime', 30);
            $table->unsignedInteger('bytes');
            $table->unsignedSmallInteger('width')->nullable();
            $table->unsignedSmallInteger('height')->nullable();
            $table->unsignedInteger('duration_ms')->nullable();
            $table->char('sha256', 64);
            $table->string('original_name', 120)->nullable();
            $table->foreignId('uploaded_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        // One row per editable section: the row everyone locks, the pointers and the optimistic version.
        Schema::create('content_sections', function (Blueprint $table) {
            $table->string('key', 20)->primary();
            $table->unsignedBigInteger('published_revision_id')->nullable();
            $table->unsignedBigInteger('draft_revision_id')->nullable();
            $table->unsignedInteger('lock_version')->default(0);
            $table->timestamp('updated_at')->nullable();
        });

        // Every saved version. Published history is never edited: a rollback publishes a new copy.
        Schema::create('content_revisions', function (Blueprint $table) {
            $table->id();
            $table->string('section', 20);
            $table->unsignedInteger('version');
            $table->enum('state', ['draft', 'published', 'archived', 'discarded']);
            $table->json('data');
            $table->unsignedInteger('restored_from')->nullable(); // version number copied by a rollback
            $table->foreignId('author_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('published_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->foreign('section')->references('key')->on('content_sections')->restrictOnDelete();
            $table->unique(['section', 'version']);
            $table->index(['section', 'state']);
        });

        Schema::table('content_sections', function (Blueprint $table) {
            $table->foreign('published_revision_id')->references('id')->on('content_revisions')->restrictOnDelete();
            $table->foreign('draft_revision_id')->references('id')->on('content_revisions')->nullOnDelete();
        });

        $now = now();
        DB::table('content_sections')->insert(array_map(fn ($key) => ['key' => $key, 'updated_at' => $now],
            ['couple', 'event', 'gallery', 'story', 'audio', 'game']));
    }

    public function down(): void
    {
        Schema::table('content_sections', function (Blueprint $table) {
            $table->dropForeign(['published_revision_id']);
            $table->dropForeign(['draft_revision_id']);
        });
        Schema::dropIfExists('content_revisions');
        Schema::dropIfExists('content_sections');
        Schema::dropIfExists('content_assets');
    }
};
