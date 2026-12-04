<?php

namespace App\Support;

use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Streams Excel-compatible CSV (UTF-8 with BOM). Rows are written as they are read, so large
 * exports never sit in memory or in the browser.
 */
class Csv
{
    /**
     * @param  list<string>  $headers
     * @param  iterable<array<int, mixed>>  $rows
     */
    public static function download(string $filename, array $headers, iterable $rows, string $delimiter = ','): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows, $delimiter) {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                return;
            }
            fwrite($out, "\u{FEFF}");
            fputcsv($out, $headers, $delimiter, '"', '');
            foreach ($rows as $row) {
                fputcsv($out, array_map([self::class, 'cell'], $row), $delimiter, '"', '');
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Neutralises spreadsheet formulas (OWASP CSV injection): a leading = + - @ tab or CR gets a quote prefix. */
    public static function cell(mixed $value): string
    {
        $text = match (true) {
            $value === null => '',
            is_bool($value) => $value ? 'ya' : 'tidak',
            default => (string) $value,
        };

        return preg_match('/^[=+\-@\t\r]/', $text) ? "'".$text : $text;
    }

    public static function filename(string $subject): string
    {
        return 'jalan-berdua_'.$subject.'_'.now(config('wedding.display_timezone'))->format('Y-m-d_Hi').'.csv';
    }
}
