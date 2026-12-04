<?php

namespace App\Http\Resources;

use App\Guest\GameProgress;
use App\Models\GuestProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin GuestProfile */
class GuestProfileResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'displayName' => $this->display_name,
            'avatar' => $this->avatar,
            'isBlocked' => $this->isBlocked(),
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'progress' => GameProgress::state($this->resource),
        ];
    }
}
