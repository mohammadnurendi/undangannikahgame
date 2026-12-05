<?php

namespace App\Http\Requests\Admin;

class MemoryFilters extends ListFilters
{
    public const SORTS = ['newest', 'oldest', 'name'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...$this->commonRules(),
            'read' => ['nullable', 'in:unread,read'],
            'favorite' => ['nullable', 'boolean'],
            'flagged' => ['nullable', 'boolean'],
            'status' => ['nullable', 'in:first,revised'],
            'source' => ['nullable', 'in:real,demo'],
            'sort' => ['nullable', 'in:'.implode(',', self::SORTS)],
        ];
    }
}
