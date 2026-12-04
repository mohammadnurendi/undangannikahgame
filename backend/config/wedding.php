<?php

// Project-specific settings. Values that protect safety (limits, ceilings) are
// read here once so code never calls env() directly.
return [

    'display_timezone' => env('WEDDING_DISPLAY_TIMEZONE', 'Asia/Jakarta'),

    // Comma-separated IPs/CIDRs allowed to set X-Forwarded-*; empty = trust none.
    'trusted_proxies' => env('TRUSTED_PROXIES', ''),

    // Local-only one-click login for a development test account (no TOTP). Can never be enabled outside
    // APP_ENV=local; production refuses to boot when WEDDING_DEV_LOGIN is set (EnvironmentGuard).
    'dev_login' => [
        'enabled' => env('APP_ENV') === 'local' && filter_var(env('WEDDING_DEV_LOGIN', false), FILTER_VALIDATE_BOOL),
        'requested' => filter_var(env('WEDDING_DEV_LOGIN', false), FILTER_VALIDATE_BOOL),
        'email' => env('WEDDING_DEV_LOGIN_EMAIL'),
    ],

    'admin' => [
        // Product decision: three admin accounts (Rifqi, Nadzhifah, developer).
        'max_accounts' => 3,
        // Minutes since login after which the admin must sign in again, regardless of activity.
        'absolute_session_minutes' => (int) env('SESSION_ABSOLUTE_LIFETIME', 720),
        'idle_session_minutes' => (int) env('SESSION_LIFETIME', 60),
    ],

    'guest' => [
        'session_days' => (int) env('GUEST_SESSION_DAYS', 365),
        'cookie' => env('SESSION_SECURE_COOKIE', false) ? '__Host-jb_guest' : 'jb_guest',
        'secure_cookie' => (bool) env('SESSION_SECURE_COOKIE', false),
        // Minimum seconds between last_seen_at writes, to avoid a DB write per request.
        'touch_interval_seconds' => 600,
        // Generous per-IP limits: a whole venue may share one NAT address.
        'rate_limits' => [
            'session_per_ip_per_minute' => 120,
            'api_per_session_per_minute' => 120,
            'api_per_ip_per_minute' => 1200,
        ],
        'max_json_bytes' => 16 * 1024,
    ],

    'idempotency' => [
        'ttl_hours' => 24,
    ],

    'turnstile' => [
        'site_key' => env('TURNSTILE_SITE_KEY', ''),
        'secret_key' => env('TURNSTILE_SECRET_KEY', ''),
        'verify_url' => 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    ],

];
