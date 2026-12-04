<?php

namespace App\Http\Requests\Guest;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Validates a self-reported guest name and avatar. Names are display text only, not identity.
 * POST requires both fields; PATCH /me accepts either.
 */
class GuestProfileRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('displayName'))) {
            // Collapse whitespace so "  Budi   Santoso " and "Budi Santoso" are stored alike.
            $this->merge(['displayName' => trim((string) preg_replace('/\s+/u', ' ', $this->input('displayName')))]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $presence = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            // No control/format characters (\p{C}); everything else is allowed and escaped on output.
            'displayName' => [$presence, 'string', 'min:1', 'max:60', 'regex:/^[^\p{C}]+$/u'],
            'avatar' => [$presence, 'string', 'in:male,female'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'displayName.required' => 'Isi namamu terlebih dahulu.',
            'displayName.max' => 'Nama maksimal 60 karakter.',
            'displayName.regex' => 'Nama mengandung karakter yang tidak didukung.',
            'displayName.*' => 'Nama tidak valid.',
            'avatar.*' => 'Pilih karakter laki-laki atau perempuan.',
        ];
    }
}
