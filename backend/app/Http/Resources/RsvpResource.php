<?php

namespace App\Http\Resources;

use App\Models\Rsvp;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Rsvp */
class RsvpResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'name' => $this->respondent_name,
            'status' => $this->status,
            'partySize' => $this->party_size,
            'updatedAt' => $this->updated_at->toIso8601ZuluString(),
        ];
    }
}
