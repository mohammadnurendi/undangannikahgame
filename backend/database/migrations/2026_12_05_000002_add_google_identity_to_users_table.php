<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Google's stable subject ID ("sub"); the email is never used as the identity key.
            $table->string('google_sub', 255)->nullable()->unique()->after('email');
            $table->string('google_email')->nullable()->after('google_sub');
            $table->timestamp('google_linked_at')->nullable()->after('google_email');
            // Google-only admins have no password; password + TOTP stays an optional fallback.
            $table->string('password')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['google_sub']);
            $table->dropColumn(['google_sub', 'google_email', 'google_linked_at']);
        });
        // password stays nullable on rollback: forcing NOT NULL would fail for Google-only accounts.
    }
};
