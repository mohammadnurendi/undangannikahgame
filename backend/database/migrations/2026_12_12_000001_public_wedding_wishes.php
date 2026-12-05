<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Public Wedding Wishes: text wishes are public only with the guest's consent (public_at) and unless an admin
    // hid them (hidden_at). Existing wishes stay private (public_at NULL). Voice/video never use these columns.
    public function up(): void
    {
        Schema::table('memories', function (Blueprint $table) {
            $table->timestamp('public_at')->nullable()->after('last_submitted_at');
            $table->timestamp('hidden_at')->nullable()->after('public_at');
            $table->index(['kind', 'hidden_at', 'public_at'], 'memories_public_wishes_index');
        });
    }

    public function down(): void
    {
        Schema::table('memories', function (Blueprint $table) {
            $table->dropIndex('memories_public_wishes_index');
            $table->dropColumn(['public_at', 'hidden_at']);
        });
    }
};
