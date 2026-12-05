<?php

namespace App\Console\Commands;

use App\Gift\GatewayUnavailable;
use App\Gift\GiftLedger;
use App\Models\Gift;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

/** Safety net for lost notifications: re-checks pending gateway gifts with the provider. */
class GiftsSync extends Command
{
    protected $signature = 'wedding:gifts-sync {--limit=100}';

    protected $description = 'Periksa ulang status hadiah online yang masih menunggu ke penyedia pembayaran';

    public function handle(GiftLedger $ledger): int
    {
        $provider = GiftLedger::provider();
        if ($provider === null) {
            $this->info('No gateway configured.');

            return self::SUCCESS;
        }
        $gifts = Gift::where('source', 'gateway')->where('status', 'pending')
            ->where('provider', $provider->name())->where('environment', $provider->environment())
            ->where('created_at', '<', now()->subMinutes((int) config('wedding.gifts.sync_after_minutes')))
            ->orderByRaw('status_checked_at IS NOT NULL, status_checked_at')
            ->limit(max(1, (int) $this->option('limit')))->get();

        $changed = $failed = 0;
        foreach ($gifts as $gift) {
            try {
                $changed += $ledger->sync($gift)->status !== 'pending' ? 1 : 0;
            } catch (GatewayUnavailable $e) {
                $failed++;
                Log::warning('gift.sync_failed', ['gift' => $gift->id, 'error' => $e->getMessage()]);
            }
        }
        $this->info("Checked {$gifts->count()}, changed {$changed}, failed {$failed}.");

        return self::SUCCESS;
    }
}
