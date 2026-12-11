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

    // Wedding memories (Phase 4). Product limits are compiled here on purpose: the dashboard can switch
    // features and the storage quota, never raise duration/size/revision limits (PRODUCT.md, ADR-032).
    'memories' => [
        'disk' => 'local', // storage/app/private — never linked publicly
        'dir' => 'media',
        'tmp_dir' => 'media-tmp',
        'export_dir' => 'memory-exports',
        'max_successful_per_kind' => 2, // first submission + one revision
        'kinds' => [
            // Owner decision 2026-12-05 (ADR-056): real phones record at their own default bitrate.
            'audio' => ['max_bytes' => 500_000, 'max_ms' => 10_000],
            'video' => ['max_bytes' => 2_000_000, 'max_ms' => 5_000, 'max_side' => 1280],
        ],
        'min_duration_ms' => 300,
        // Whole multipart request (file + fields); larger bodies are refused before the file is touched.
        'transport_limit_bytes' => 2_200_000,
        'disk_free_margin_bytes' => 200 * 1024 * 1024,
        'processing_slots' => 3, // concurrent ffprobe validations
        'stale_minutes' => 15, // reservation of an upload that never finished
        'uploads_per_session_per_hour' => 30,
        'ffprobe' => [
            'binary' => env('FFPROBE_BINARY', 'ffprobe'),
            'ffmpeg_binary' => env('FFMPEG_BINARY', 'ffmpeg'), // full decode check only, never transcoding on the request path
            'timeout_seconds' => 10,
            // Address-space (virtual) limit via prlimit; ffmpeg 7 starts internal threads per stream, 256 MB is too tight.
            'memory_bytes' => 512 * 1024 * 1024,
        ],
        'exports' => [
            'max_active' => 2,
            'ttl_hours' => 24,
            'max_selected' => 500,
            'timeout_seconds' => 900,
        ],
    ],

    // Wedding gift (Phase 5). There is no live adapter: real transactions are impossible until a later,
    // explicitly approved change adds one (written merchant eligibility, ROADMAP Phase 5 gate).
    // production | staging. Both run APP_ENV=production with every boot guard; staging (only on a staging.* APP_URL)
    // may additionally use GIFT_PROVIDER=midtrans_sandbox so the real Midtrans sandbox webhook can be tested over HTTPS.
    'deployment' => env('WEDDING_DEPLOYMENT', 'production'),

    'gifts' => [
        // none | mock (local/E2E only, refused in production) | midtrans_sandbox
        'provider' => env('GIFT_PROVIDER', 'none'),
        'midtrans' => [
            // Sandbox credentials only: every URL below is the Midtrans SANDBOX host, so a production key cannot move
            // real money here (sandbox rejects it). Keys in the production "Mid-server-…" format are refused outright.
            // Server Key: Basic auth for Snap and the status API.
            'server_key' => env('MIDTRANS_SERVER_KEY', ''),
            // Signature Secret Key (dashboard → Access Keys): verifies notification signature_key since 28 Oct 2026,
            // SHA512(order_id + status_code + gross_amount + key). PREVIOUS is optional, only while rotating.
            'signature_secret_key' => env('MIDTRANS_SIGNATURE_SECRET_KEY', ''),
            'signature_secret_key_previous' => env('MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS', ''),
            'snap_url' => 'https://app.sandbox.midtrans.com/snap/v1/transactions',
            'api_url' => 'https://api.sandbox.midtrans.com',
            // shortcut: Snap value for QRIS is not stated on the docs pages read 2026-12-05; confirm in the sandbox smoke test.
            'enabled_payments' => ['other_qris'],
            'timeout_seconds' => 10,
        ],
        'currency' => 'IDR',
        'min_amount' => 1_000,
        'max_gateway_amount' => 10_000_000, // QRIS per-transaction cap in Indonesia
        'max_manual_amount' => 100_000_000, // manual transfer claims and cash entries
        'presets' => [50_000, 100_000, 200_000, 500_000],
        'checkout_expiry_minutes' => 60,
        'proof' => ['dir' => 'gift-proofs', 'max_bytes' => 1_500_000, 'mimes' => ['image/jpeg', 'image/png', 'image/webp']],
        // Static QRIS (open amount) shown in Amplop while Midtrans is off (owner request 2026-12-11). No webhook: guests
        // never see an automatic "paid"; admins record received gifts by hand. The image lives only on the server's
        // private disk (never git, never the CMS), so changing the payment destination needs server access.
        'qris' => ['name' => env('GIFT_QRIS_NAME', ''), 'disk' => 'local', 'path' => 'gift/qris.jpg'],
        'creates_per_session_per_hour' => 20,
        'sync_after_minutes' => 10, // scheduler re-checks pending gateway gifts older than this
    ],

    // Invitation content (Phase 6). Limits are compiled here; the dashboard edits content, never these ceilings.
    'content' => [
        'disk' => 'local', // storage/app/private — served only through ContentAssetController, never linked
        'dir' => 'content',
        'images' => ['max_bytes' => 600_000, 'min_side' => 200, 'max_side' => 2400, 'mimes' => ['image/jpeg', 'image/png', 'image/webp']],
        // 2 MB fits PHP's default upload_max_filesize; music loads only after audio is allowed (first tap).
        'audio' => ['max_bytes' => 2_000_000, 'max_seconds' => 300, 'mimes' => ['audio/mpeg', 'audio/ogg', 'audio/mp4', 'audio/x-m4a']],
        // Gallery prewedding video only (not guest memories): MP4 H.264 (+AAC), played on demand, never preloaded.
        'video' => ['max_bytes' => 12_000_000, 'max_seconds' => 180, 'max_side' => 1920, 'mimes' => ['video/mp4']],
        'preview_minutes' => 30,
        'uploads_per_admin_per_hour' => 60,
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
