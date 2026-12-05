<?php

// Child process for the gift concurrency test. Never used outside tests.
//   notify <giftId> <body>      → applies one provider notification, prints the resulting status
//   checkout <profileId> <key>  → starts a checkout, prints the gift id or the API error code

use App\Exceptions\ApiException;
use App\Gift\GiftLedger;
use App\Models\Gift;
use App\Models\GuestProfile;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
config(['wedding.gifts.provider' => 'mock']);

$ledger = app(GiftLedger::class);
try {
    if ($argv[1] === 'notify') {
        echo $ledger->sync(Gift::findOrFail($argv[2]), 'provider', hash('sha256', 'mock|'.$argv[3]))->status;
    } else {
        $profile = GuestProfile::with('browserSession')->findOrFail($argv[2]);
        echo $ledger->createGateway($profile, $profile->browserSession, 100_000, false, $argv[3])->id;
    }
} catch (ApiException $e) {
    echo $e->errorCode;
}
