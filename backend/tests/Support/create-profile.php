<?php

// Child process for the concurrency test: boots the app and tries to create one profile.
// Prints "created" or the API error code. Never used outside tests.

use App\Actions\Guest\CreateGuestProfile;
use App\Exceptions\ApiException;
use App\Models\BrowserSession;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$session = BrowserSession::findOrFail($argv[1]);

try {
    app(CreateGuestProfile::class)->handle($session, 'Tamu Paralel '.$argv[2], 'male');
    echo 'created';
} catch (ApiException $e) {
    echo $e->errorCode;
}
