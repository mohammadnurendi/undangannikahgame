<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    // Gallery prewedding video (Phase 6.1 media). Guest memory videos stay in their own tables.
    public function up(): void
    {
        DB::statement("ALTER TABLE content_assets MODIFY kind ENUM('image', 'audio', 'video') NOT NULL");
    }

    public function down(): void
    {
        if (DB::table('content_assets')->where('kind', 'video')->exists()) {
            throw new RuntimeException('Remove gallery video assets before rolling back.');
        }
        DB::statement("ALTER TABLE content_assets MODIFY kind ENUM('image', 'audio') NOT NULL");
    }
};
