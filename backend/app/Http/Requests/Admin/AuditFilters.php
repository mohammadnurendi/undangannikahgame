<?php

namespace App\Http\Requests\Admin;

class AuditFilters extends ListFilters
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...$this->commonRules(),
            'action' => ['nullable', 'string', 'max:64', 'regex:/^[a-z0-9_.]+$/'],
            'actor_type' => ['nullable', 'in:admin,guest,system'],
            'admin_id' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }
}
