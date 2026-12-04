<?php

namespace App\Http\Requests\Admin;

class GuestFilters extends ListFilters
{
    public const SORTS = ['newest', 'oldest', 'name', 'last_seen'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...$this->commonRules(),
            'status' => ['nullable', 'in:active,blocked'],
            'rsvp' => ['nullable', 'in:none,attending,not_attending,undecided'],
            'duplicates' => ['nullable', 'boolean'],
            'source' => ['nullable', 'in:real,demo'],
            'progress' => ['nullable', 'in:not_started,playing,completed'],
            'sort' => ['nullable', 'in:'.implode(',', self::SORTS)],
        ];
    }
}
