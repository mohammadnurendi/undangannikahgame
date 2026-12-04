<?php

namespace App\Support;

use App\Logging\RedactSensitiveData;
use App\Models\AuditLog;
use App\Models\BrowserSession;
use App\Models\User;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Context;

/**
 * Writes append-only audit records. Metadata is redacted with the same rules as logs.
 */
class Audit
{
    /**
     * @param  array<string, mixed>  $metadata
     */
    public static function record(string $action, ?Authenticatable $actor = null, ?Model $target = null, array $metadata = []): AuditLog
    {
        $request = app()->runningInConsole() ? null : request();

        return AuditLog::create([
            'actor_type' => match (true) {
                $actor instanceof User => 'admin',
                $actor instanceof BrowserSession => 'guest',
                default => 'system',
            },
            'actor_id' => $actor ? (string) $actor->getAuthIdentifier() : null,
            'action' => $action,
            'target_type' => $target ? class_basename($target) : null,
            'target_id' => $target ? (string) $target->getKey() : null,
            'ip_address' => $request?->ip(),
            'request_id' => Context::get('request_id'),
            'metadata' => $metadata === [] ? null : RedactSensitiveData::redact($metadata),
        ]);
    }
}
