<?php

// Child process for the concurrency test: one submission. Prints "ok" or the API error code.
// argv: profile id, kind, text or fixture path, idempotency key, private disk root (isolated test directory).

use App\Exceptions\ApiException;
use App\Memory\MemoryStore;
use App\Models\GuestProfile;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
config(['filesystems.disks.local.root' => $argv[5]]);

$profile = GuestProfile::with('browserSession')->findOrFail($argv[1]);
$store = app(MemoryStore::class);

try {
    if ($argv[2] === 'text') {
        DB::connection()->beforeExecuting(static function (string $query) use ($argv): void {
            if (str_contains($query, '`guest_profiles`') && str_ends_with($query, 'for update')) {
                touch($argv[5].'/text-lock-'.getmypid());
            }
        });
        $store->submitText($profile, $profile->browserSession, $argv[3], $argv[4]);
    } else {
        $store->submitMedia($profile, $profile->browserSession, $argv[2], new UploadedFile($argv[3], 'x.webm', null, null, true), $argv[4]);
    }
    echo 'ok';
} catch (ApiException $e) {
    echo $e->errorCode;
}
