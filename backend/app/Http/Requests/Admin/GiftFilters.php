<?php

namespace App\Http\Requests\Admin;

use App\Models\Gift;

class GiftFilters extends ListFilters
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...$this->commonRules(),
            'status' => ['nullable', 'in:'.implode(',', Gift::STATUSES)],
            'source' => ['nullable', 'in:'.implode(',', Gift::SOURCES)],
            'money' => ['nullable', 'in:real,test'],
            'review' => ['nullable', 'boolean'],
            'anonymous' => ['nullable', 'in:yes,no'],
            'sort' => ['nullable', 'in:newest,oldest,amount'],
        ];
    }
}
