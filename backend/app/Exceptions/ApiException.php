<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * An expected API failure with a stable machine-readable code and a safe Indonesian message.
 */
class ApiException extends RuntimeException
{
    /** @param  array<string, string>  $headers */
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly array $headers = [],
    ) {
        parent::__construct($message);
    }
}
