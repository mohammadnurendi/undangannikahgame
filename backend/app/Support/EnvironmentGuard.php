<?php

namespace App\Support;

/**
 * Refuses to boot production with unsafe configuration (fail fast instead of running insecurely).
 */
class EnvironmentGuard
{
    /** Cloudflare's documented dummy keys (developers.cloudflare.com/turnstile/troubleshooting/testing): never in production. */
    public const TURNSTILE_TEST_KEY = '/^[123]x0{20,}[A-F]{2}$/';

    /**
     * @param  array<string, mixed>  $config  flattened config values
     * @return list<string> human-readable problems; empty when safe
     */
    public static function problems(array $config): array
    {
        $deployment = $config['wedding.deployment'] ?? 'production';
        $stagingHost = str_starts_with((string) parse_url((string) ($config['app.url'] ?? ''), PHP_URL_HOST), 'staging.');
        $provider = $config['wedding.gifts.provider'] ?? 'none';
        $checks = [
            'WEDDING_DEPLOYMENT must be production or staging' => in_array($deployment, ['production', 'staging'], true),
            'WEDDING_DEPLOYMENT=staging requires a staging.* APP_URL' => $deployment !== 'staging' || $stagingHost,
            'APP_KEY must be set' => ($config['app.key'] ?? '') !== '',
            'APP_DEBUG must be false' => ($config['app.debug'] ?? true) === false,
            'APP_URL must use https' => str_starts_with((string) ($config['app.url'] ?? ''), 'https://'),
            'SESSION_SECURE_COOKIE must be true' => ($config['session.secure'] ?? false) === true,
            'SESSION_HTTP_ONLY must be true' => ($config['session.http_only'] ?? false) === true,
            'SESSION_ENCRYPT must be true' => ($config['session.encrypt'] ?? false) === true,
            'HASH_DRIVER must be argon2id' => ($config['hashing.driver'] ?? '') === 'argon2id',
            'DB_PASSWORD must be set' => ($config['database.password'] ?? '') !== '',
            'WEDDING_DEV_LOGIN must be false' => ($config['wedding.dev_login.requested'] ?? false) === false,
            // Empty keys would silently switch the challenge off (a bypass); test keys accept a public dummy token.
            'TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must be set' => ($config['wedding.turnstile.site_key'] ?? '') !== '' && ($config['wedding.turnstile.secret_key'] ?? '') !== '',
            'Turnstile testing keys are not allowed in production' => ! preg_match(self::TURNSTILE_TEST_KEY, (string) ($config['wedding.turnstile.site_key'] ?? ''))
                && ! preg_match(self::TURNSTILE_TEST_KEY, (string) ($config['wedding.turnstile.secret_key'] ?? '')),
            // Mock and sandbox move test money only; no live adapter exists until merchant use is approved in writing.
            // Staging (staging.* host only) may use the sandbox adapter, which can only reach Midtrans sandbox hosts.
            'GIFT_PROVIDER must be none in production' => $provider === 'none' || ($deployment === 'staging' && $stagingHost && $provider === 'midtrans_sandbox'),
            'GOOGLE_REDIRECT_URI must use https' => ($config['services.google.client_id'] ?? '') === '' || str_starts_with((string) ($config['services.google.redirect'] ?? ''), 'https://'),
        ];

        return array_keys(array_filter($checks, fn (bool $ok) => ! $ok));
    }
}
