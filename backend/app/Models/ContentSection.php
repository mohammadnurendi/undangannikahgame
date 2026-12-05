<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One editable invitation section. Written only through App\Content\ContentStore (row-locked).
 *
 * @property string $key
 * @property int|null $published_revision_id
 * @property int|null $draft_revision_id
 * @property int $lock_version
 * @property Carbon|null $updated_at
 */
class ContentSection extends Model
{
    public const CREATED_AT = null;

    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = ['*'];

    /** @return BelongsTo<ContentRevision, $this> */
    public function published(): BelongsTo
    {
        return $this->belongsTo(ContentRevision::class, 'published_revision_id');
    }

    /** @return BelongsTo<ContentRevision, $this> */
    public function draft(): BelongsTo
    {
        return $this->belongsTo(ContentRevision::class, 'draft_revision_id');
    }
}
