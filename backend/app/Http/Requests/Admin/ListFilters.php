<?php

namespace App\Http\Requests\Admin;

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Base for dashboard list/export filters. Every parameter is allowlisted; dates are
 * calendar days in Asia/Jakarta and converted to UTC bounds for queries.
 */
abstract class ListFilters extends FormRequest
{
    public const PER_PAGE = [10, 25, 50, 100];

    /** @return array<string, mixed> */
    protected function commonRules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'per_page' => ['nullable', 'integer', 'in:'.implode(',', self::PER_PAGE)],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'delimiter' => ['nullable', 'in:comma,semicolon'],
        ];
    }

    /** @return array{0: CarbonImmutable|null, 1: CarbonImmutable|null} UTC bounds [from, to) */
    public function utcRange(): array
    {
        $tz = config('wedding.display_timezone');
        $from = $this->validated('from');
        $to = $this->validated('to');

        return [
            $from ? CarbonImmutable::createFromFormat('Y-m-d', $from, $tz)->startOfDay()->utc() : null,
            $to ? CarbonImmutable::createFromFormat('Y-m-d', $to, $tz)->addDay()->startOfDay()->utc() : null,
        ];
    }

    public function perPage(): int
    {
        return (int) ($this->validated('per_page') ?? 25);
    }

    public function delimiter(): string
    {
        return $this->validated('delimiter') === 'semicolon' ? ';' : ',';
    }

    /**
     * Filters echoed back to the page (only validated, non-secret values).
     *
     * @return array<string, mixed>
     */
    public function filters(): array
    {
        return collect($this->validated())->except(['page', 'delimiter'])->filter(fn ($v) => $v !== null && $v !== '')->all();
    }

    /** Escapes LIKE wildcards in a user-supplied search term. */
    public static function like(string $term): string
    {
        return '%'.addcslashes($term, '\%_').'%';
    }
}
