<?php

namespace App\Http\Requests\Admin;

class RsvpFilters extends ListFilters
{
    public const SORTS = ['updated_desc', 'updated_asc', 'name', 'party_desc'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...$this->commonRules(),
            'status' => ['nullable', 'in:attending,not_attending,undecided'],
            'source' => ['nullable', 'in:real,demo'],
            'sort' => ['nullable', 'in:'.implode(',', self::SORTS)],
        ];
    }
}
