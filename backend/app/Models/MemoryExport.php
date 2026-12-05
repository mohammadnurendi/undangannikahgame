<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A private ZIP of memories built by a queued job; downloadable by admins until it expires.
 *
 * @property string $id
 * @property int $user_id
 * @property string $kind
 * @property array<string, mixed> $scope
 * @property string $status
 * @property int $file_count
 * @property int $bytes
 * @property string|null $storage_key
 * @property string|null $error
 * @property Carbon|null $started_at
 * @property Carbon|null $finished_at
 * @property Carbon|null $expires_at
 * @property Carbon $created_at
 * @property-read User $user
 */
class MemoryExport extends Model
{
    use HasUlids;

    public const KINDS = [...Memory::KINDS, 'all'];

    protected $guarded = ['*'];

    protected $hidden = ['storage_key'];

    protected function casts(): array
    {
        return [
            'scope' => 'array', 'file_count' => 'integer', 'bytes' => 'integer',
            'started_at' => 'datetime', 'finished_at' => 'datetime', 'expires_at' => 'datetime',
        ];
    }

    /** The storage row serializes ZIP admission with privacy deletions. Call inside a transaction. */
    public static function lockAdmission(): void
    {
        WeddingSetting::where('key', 'memories.storage_limit_mb')->lockForUpdate()->firstOrFail();
    }

    public function archiveKey(): string
    {
        return config('wedding.memories.export_dir')."/{$this->id}.zip";
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
