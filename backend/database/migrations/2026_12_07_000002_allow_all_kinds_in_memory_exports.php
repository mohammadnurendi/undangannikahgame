<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('memory_exports', function (Blueprint $table) {
            $table->enum('kind', ['text', 'audio', 'video', 'all'])->change();
        });

        // Keep any value previously configured by the admin or created by the first upload.
        DB::table('wedding_settings')->insertOrIgnore([
            'key' => 'memories.storage_limit_mb', 'value' => '5120', 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('memory_exports')->where('kind', 'all')->delete();
        Schema::table('memory_exports', function (Blueprint $table) {
            $table->enum('kind', ['text', 'audio', 'video'])->change();
        });
        // The operational storage setting still applies to uploads after rollback.
    }
};
