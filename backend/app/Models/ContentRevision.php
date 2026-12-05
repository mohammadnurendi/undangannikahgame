<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $section
 * @property int $version
 * @property string $state draft|published|archived|discarded
 * @property array<string, mixed> $data
 * @property int|null $restored_from
 * @property int $author_id
 * @property int|null $published_by
 * @property Carbon|null $published_at
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
class ContentRevision extends Model
{
    protected $guarded = ['*'];

    protected function casts(): array
    {
        return ['data' => 'array', 'published_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }
}
