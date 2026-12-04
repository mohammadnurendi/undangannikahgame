<?php

namespace App\Support;

/**
 * Refuses to boot production with unsafe configuration (fail fast instead of running insecurely).
 */
class EnvironmentGuard
{
    /**
     * @param  array<string, mixed>  $config  flattened config values
     * @return list<string> human-readable problems; empty when safe
     */
    public static function problems(array $config): array
    {
        $checks = [
            'APP_KEY must be set' => ($config['app.key'] ?? '') !== '',
            'APP_DEBUG must be false' => ($config['app.debug'] ?? true) === false,
            'APP_URL must use https' => str_starts_with((string) ($config['app.url'] ?? ''), 'https://'),
            'SESSION_SECURE_COOKIE must be true' => ($config['session.secure'] ?? false) === true,
            'SESSION_HTTP_ONLY must be true' => ($config['session.http_only'] ?? false) === true,
            'SESSION_ENCRYPT must be true' => ($config['session.encrypt'] ?? false) === true,
            'HASH_DRIVER must be argon2id' => ($config['hashing.driver'] ?? '') === 'argon2id',
            'DB_PASSWORD must be set' => ($config['database.password'] ?? '') !== '',
            'WEDDING_DEV_LOGIN must be false' => ($config['wedding.dev_login.requested'] ?? false) === false,
            'GOOGLE_REDIRECT_URI must use https' => ($config['services.google.client_id'] ?? '') === '' || str_starts_with((string) ($config['services.google.redirect'] ?? ''), 'https://'),
        ];

        return array_keys(array_filter($checks, fn (bool $ok) => ! $ok));
    }
}
