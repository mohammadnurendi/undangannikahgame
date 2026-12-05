<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per gift: gateway checkout, manual transfer claim or cash envelope recorded by an admin.
        // Amounts are integer rupiah. Fee/net NULL means "unknown" (gateways do not report fees per transaction).
        Schema::create('gifts', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('guest_profile_id')->nullable()->constrained('guest_profiles')->nullOnDelete();
            $table->enum('source', ['gateway', 'manual', 'cash']);
            // mock/sandbox = test money; live is reserved for a future, explicitly approved adapter.
            $table->enum('environment', ['mock', 'sandbox', 'live']);
            $table->string('provider', 20)->nullable();
            $table->string('provider_order_id', 50)->nullable()->unique();
            $table->string('provider_transaction_id', 64)->nullable()->unique();
            $table->string('payment_type', 30)->nullable();
            $table->string('checkout_url', 500)->nullable();
            $table->unsignedBigInteger('amount');
            $table->unsignedBigInteger('fee')->nullable();
            $table->unsignedBigInteger('net')->nullable();
            $table->char('currency', 3)->default('IDR');
            $table->enum('status', ['pending', 'paid', 'failed', 'expired', 'refunded', 'rejected', 'reversed']);
            $table->boolean('anonymous')->default(false);
            // Manual claim / cash details typed by the guest or admin; used only for reconciliation.
            $table->string('sender_name', 80)->nullable();
            $table->string('reference', 80)->nullable();
            $table->timestamp('transferred_at')->nullable();
            $table->string('proof_key', 120)->nullable()->unique();
            $table->string('proof_mime', 20)->nullable();
            $table->string('idempotency_key', 64)->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('status_checked_at')->nullable();
            $table->timestamp('needs_review_at')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->unique(['guest_profile_id', 'idempotency_key']);
            $table->index(['status', 'created_at']);
            $table->index(['source', 'status']);
        });

        // Append-only history of every gift: provider notifications (deduplicated), status changes,
        // reconciliation, corrections. Never updated or deleted by the application.
        Schema::create('gift_events', function (Blueprint $table) {
            $table->id();
            $table->foreignUlid('gift_id')->constrained('gifts')->restrictOnDelete();
            $table->string('type', 30);
            $table->string('dedupe_key', 64)->nullable()->unique();
            $table->string('from_status', 12)->nullable();
            $table->string('to_status', 12)->nullable();
            $table->enum('actor_type', ['guest', 'admin', 'provider', 'system']);
            $table->string('actor_id', 64)->nullable();
            $table->string('reason', 500)->nullable();
            $table->json('data')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['gift_id', 'id']);
        });

        // Money actually received from the gateway into the recipient account (from the provider's
        // settlement report). Recorded by hand: there is no payout integration. Voided, never deleted.
        Schema::create('payout_records', function (Blueprint $table) {
            $table->id();
            $table->enum('environment', ['sandbox', 'live']);
            $table->unsignedBigInteger('amount');
            $table->unsignedBigInteger('fee')->nullable();
            $table->date('received_on');
            $table->string('reference', 80);
            $table->string('note', 500)->nullable();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('voided_at')->nullable();
            $table->foreignId('voided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->string('void_reason', 500)->nullable();
            $table->timestamps();
        });

        // The single recipient bank account shown to guests = the latest approved row.
        // A change is proposed by any admin and approved by a different owner (bride/groom), both re-authenticated.
        Schema::create('recipient_account_changes', function (Blueprint $table) {
            $table->id();
            $table->string('bank_name', 60);
            $table->string('account_number', 30);
            $table->string('account_holder', 80);
            $table->enum('status', ['pending', 'approved', 'rejected', 'cancelled', 'superseded']);
            $table->foreignId('proposed_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->string('decision_note', 500)->nullable();
            $table->timestamps();
            $table->index(['status', 'decided_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recipient_account_changes');
        Schema::dropIfExists('payout_records');
        Schema::dropIfExists('gift_events');
        Schema::dropIfExists('gifts');
    }
};
