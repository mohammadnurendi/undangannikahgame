<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One successful submission. Media files live on the private disk under a random key.
 *
 * @property string $id
 * @property string $memory_id
 * @property int $version_no
 * @property string $idempotency_key
 * @property string|null $body
 * @property string|null $storage_key
 * @property string|null $mime
 * @property string|null $container
 * @property string|null $codecs
 * @property int $bytes
 * @property int|null $duration_ms
 * @property int|null $width
 * @property int|null $height
 * @property string|null $sha256
 * @property string $status
 * @property Carbon $consent_at
 * @property Carbon $created_at
 * @property-read Memory $memory
 */
class MemoryVersion extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    protected $hidden = ['storage_key', 'idempotency_key'];

    protected function casts(): array
    {
        return [
            'version_no' => 'integer', 'bytes' => 'integer', 'duration_ms' => 'integer', 'width' => 'integer', 'height' => 'integer',
            'consent_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Memory, $this> */
    public function memory(): BelongsTo
    {
        return $this->belongsTo(Memory::class);
    }

    /** File extension that matches the real container (never taken from the uploaded file name). */
    public function extension(): string
    {
        return match (true) {
            $this->container === 'webm' => 'webm',
            $this->container === 'ogg' => 'ogg',
            $this->container === 'mp4' && str_starts_with((string) $this->mime, 'audio/') => 'm4a',
            $this->container === 'mp4' => 'mp4',
            default => 'bin',
        };
    }
}
