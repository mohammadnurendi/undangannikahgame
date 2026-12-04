<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('guest_profiles', function (Blueprint $table) {
            // Normalised name for "possible duplicate" hints only; never used to merge or identify.
            $table->string('name_key', 60)->default('')->after('display_name')->index();
            $table->timestamp('last_seen_at')->nullable()->after('avatar')->index();
            $table->timestamp('blocked_at')->nullable()->after('last_seen_at')->index();
            $table->foreignId('blocked_by')->nullable()->after('blocked_at')->constrained('users')->nullOnDelete();
            $table->string('block_reason', 200)->nullable()->after('blocked_by');
        });

        Schema::table('browser_sessions', function (Blueprint $table) {
            // Development-only simulated data, removable with `php artisan wedding:demo-data --clear`.
            $table->boolean('is_demo')->default(false)->after('profiles_created')->index();
            $table->index('blocked_at');
            $table->foreignId('blocked_by')->nullable()->after('blocked_at')->constrained('users')->nullOnDelete();
            $table->string('block_reason', 200)->nullable()->after('blocked_by');
        });

        Schema::create('rsvps', function (Blueprint $table) {
            $table->id();
            // One active RSVP per profile.
            $table->foreignUlid('guest_profile_id')->unique()->constrained('guest_profiles')->restrictOnDelete();
            $table->string('respondent_name', 60);
            $table->enum('status', ['attending', 'not_attending', 'undecided']);
            // Includes the respondent; always 0 when not attending.
            $table->unsignedTinyInteger('party_size');
            $table->enum('last_updated_by', ['guest', 'admin']);
            $table->foreignId('updated_by_admin_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['status', 'updated_at']);
            $table->index('created_at');
        });

        // Append-only history: every effective RSVP change, by guest or admin.
        Schema::create('rsvp_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rsvp_id')->constrained('rsvps')->restrictOnDelete();
            $table->enum('actor_type', ['guest', 'admin', 'system']);
            $table->string('actor_id', 26)->nullable();
            $table->string('respondent_name', 60);
            $table->enum('status', ['attending', 'not_attending', 'undecided']);
            $table->unsignedTinyInteger('party_size');
            $table->timestamp('created_at')->useCurrent();
            $table->index(['rsvp_id', 'created_at']);
        });

        DB::table('guest_profiles')->orderBy('id')->each(function (object $profile) {
            DB::table('guest_profiles')->where('id', $profile->id)
                ->update(['name_key' => Str::lower(trim((string) preg_replace('/\s+/u', ' ', $profile->display_name)))]);
        });

        $now = now();
        foreach (['guest.max_profiles' => 3, 'rsvp.enabled' => true, 'event.expected_guests' => 2000] as $key => $value) {
            DB::table('wedding_settings')->insertOrIgnore(['key' => $key, 'value' => json_encode($value), 'created_at' => $now, 'updated_at' => $now]);
        }
    }

    public function down(): void
    {
        DB::table('wedding_settings')->whereIn('key', ['guest.max_profiles', 'rsvp.enabled', 'event.expected_guests'])->delete();
        Schema::dropIfExists('rsvp_history');
        Schema::dropIfExists('rsvps');
        Schema::table('browser_sessions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('blocked_by');
            $table->dropIndex(['blocked_at']);
            $table->dropColumn(['is_demo', 'block_reason']);
        });
        Schema::table('guest_profiles', function (Blueprint $table) {
            $table->dropConstrainedForeignId('blocked_by');
            $table->dropColumn(['name_key', 'last_seen_at', 'blocked_at', 'block_reason']);
        });
    }
};
