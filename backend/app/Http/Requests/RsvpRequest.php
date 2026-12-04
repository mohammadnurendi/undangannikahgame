<?php

namespace App\Http\Requests;

use App\Models\Rsvp;
use App\Support\WeddingSettings;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Shared by the guest API and the admin dashboard: same rules, same limit from settings. */
class RsvpRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if (is_string($this->input('name'))) {
            $this->merge(['name' => trim((string) preg_replace('/\s+/u', ' ', $this->input('name')))]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:1', 'max:60', 'regex:/^[^\p{C}]+$/u'],
            'status' => ['required', 'string', Rule::in(Rsvp::STATUSES)],
            'partySize' => [
                Rule::requiredIf(fn () => $this->input('status') === 'attending'),
                'nullable', 'integer', 'min:1', 'max:'.WeddingSettings::int('rsvp.max_party_size'),
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        $max = WeddingSettings::int('rsvp.max_party_size');

        return [
            'name.required' => 'Isi nama tamu.',
            'name.max' => 'Nama maksimal 60 karakter.',
            'name.*' => 'Nama tidak valid.',
            'status.*' => 'Pilih rencana kehadiran.',
            'partySize.required' => 'Isi jumlah orang yang hadir.',
            'partySize.*' => "Jumlah orang harus antara 1 dan {$max}.",
        ];
    }

    /** @return array{name: string, status: string, partySize: int|null} */
    public function rsvpData(): array
    {
        $partySize = $this->validated('partySize');

        return ['name' => $this->validated('name'), 'status' => $this->validated('status'), 'partySize' => $partySize === null ? null : (int) $partySize];
    }
}
