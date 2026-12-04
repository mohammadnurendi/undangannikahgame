<?php

namespace App\Logging;

use Illuminate\Log\Logger;
use Monolog\Logger as Monolog;
use Monolog\LogRecord;

/**
 * Monolog tap that masks secrets in log context/extra before anything is written.
 * Also used by the audit logger so stored metadata never contains secrets.
 */
class RedactSensitiveData
{
    private const PATTERN = '/pass(word)?|secret|token|cookie|authorization|csrf|otp|totp|recovery|two_factor|api[_-]?key|signature|card|cvv|pin$|^code$/i';

    public function __invoke(Logger $logger): void
    {
        $monolog = $logger->getLogger();
        if (! $monolog instanceof Monolog) {
            return;
        }
        $monolog->pushProcessor(fn (LogRecord $record) => $record->with(
            context: self::redact($record->context),
            extra: self::redact($record->extra),
        ));
    }

    /**
     * @param  array<array-key, mixed>  $data
     * @return array<array-key, mixed>
     */
    public static function redact(array $data): array
    {
        foreach ($data as $key => $value) {
            if (is_string($key) && preg_match(self::PATTERN, $key)) {
                $data[$key] = '[REDACTED]';
            } elseif (is_array($value)) {
                $data[$key] = self::redact($value);
            }
        }

        return $data;
    }
}
