<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $kind image|audio
 * @property string $storage_key
 * @property string $mime
 * @property int $bytes
 * @property int|null $width
 * @property int|null $height
 * @property int|null $duration_ms
 * @property string $sha256
 * @property string|null $original_name
 * @property int $uploaded_by
 * @property Carbon $created_at
 */
class ContentAsset extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    protected $guarded = ['*'];

    /** Public URL used by the game; only served while published (or to a preview / an admin). */
    public static function url(string $id): string
    {
        return '/api/v1/content/assets/'.$id;
    }
}
