<?php

namespace App\Support;

use App\Models\User;
use App\Models\WeddingSetting;
use Illuminate\Support\Facades\DB;

/**
 * Typed operational settings stored in wedding_settings. Every value is clamped to a
 * compiled range, so a bad or tampered DB value can never exceed a safety ceiling.
 */
class WeddingSettings
{
    /** @var array<string, array{type: 'int'|'bool', default: int|bool, min: int, max: int}> */
    public const DEFINITIONS = [
        'guest.max_profiles' => ['type' => 'int', 'default' => 3, 'min' => 1, 'max' => 3],
        'rsvp.max_party_size' => ['type' => 'int', 'default' => 5, 'min' => 1, 'max' => 20],
        'rsvp.enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'event.expected_guests' => ['type' => 'int', 'default' => 2000, 'min' => 1, 'max' => 10000],
        'memories.enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'memories.text_enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'memories.audio_enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'memories.video_enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'memories.text_max_chars' => ['type' => 'int', 'default' => 500, 'min' => 50, 'max' => 1000],
        'memories.storage_limit_mb' => ['type' => 'int', 'default' => 5120, 'min' => 100, 'max' => 20480],
        // Gift methods only open when also configured: gateway needs a provider, manual an approved recipient account.
        'gifts.enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'gifts.gateway_enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
        'gifts.manual_enabled' => ['type' => 'bool', 'default' => true, 'min' => 0, 'max' => 1],
    ];

    public static function get(string $key): int|bool
    {
        return self::coerce($key, WeddingSetting::where('key', $key)->value('value'));
    }

    public static function int(string $key): int
    {
        return (int) self::get($key);
    }

    /** @return array<string, int|bool> */
    public static function all(): array
    {
        $stored = WeddingSetting::whereIn('key', array_keys(self::DEFINITIONS))->pluck('value', 'key');

        return collect(self::DEFINITIONS)->mapWithKeys(fn ($definition, $key) => [$key => self::coerce($key, $stored[$key] ?? null)])->all();
    }

    /** @return array<string, list<string>> validation rules keyed by setting */
    public static function rules(): array
    {
        return collect(self::DEFINITIONS)->map(fn (array $d) => $d['type'] === 'bool'
            ? ['required', 'boolean']
            : ['required', 'integer', 'min:'.$d['min'], 'max:'.$d['max']])->all();
    }

    /**
     * Saves validated values and returns the keys that actually changed (with old/new values).
     *
     * @param  array<string, mixed>  $values
     * @return array<string, array{from: int|bool, to: int|bool}>
     */
    public static function update(array $values, User $admin): array
    {
        return DB::transaction(function () use ($values, $admin) {
            $current = self::all();
            $changes = [];
            foreach ($values as $key => $value) {
                $new = self::coerce($key, $value);
                if ($new === $current[$key]) {
                    continue;
                }
                WeddingSetting::updateOrCreate(['key' => $key], ['value' => $new, 'updated_by' => $admin->id]);
                $changes[$key] = ['from' => $current[$key], 'to' => $new];
            }
            if ($changes !== []) {
                Audit::record('admin.settings_updated', $admin, null, ['changes' => $changes]);
            }

            return $changes;
        });
    }

    private static function coerce(string $key, mixed $value): int|bool
    {
        $definition = self::DEFINITIONS[$key];
        if ($definition['type'] === 'bool') {
            return $value === null ? $definition['default'] : filter_var($value, FILTER_VALIDATE_BOOL);
        }

        return max($definition['min'], min($definition['max'], $value === null ? $definition['default'] : (int) $value));
    }
}
