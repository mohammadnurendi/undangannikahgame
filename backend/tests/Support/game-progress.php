<?php

// Child process for the concurrency test: one visit or replay for a profile.
// Prints the resulting run/progress or the API error code. Never used outside tests.

use App\Exceptions\ApiException;
use App\Guest\GameProgress;
use App\Models\GuestProfile;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$profile = GuestProfile::with('browserSession')->findOrFail($argv[1]);

try {
    $state = $argv[2] === 'replay'
        ? app(GameProgress::class)->replay($profile, $profile->browserSession)
        : app(GameProgress::class)->visit($profile, $argv[2], $profile->browserSession);
    echo $state['run'].':'.count($state['visited']);
} catch (ApiException $e) {
    echo $e->errorCode;
}
