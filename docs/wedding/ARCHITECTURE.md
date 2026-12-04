# Technical specification (Laravel)

Supersedes the earlier Fastify/Drizzle/SQLite draft (see DECISIONS.md ADR-007).

## Boundaries
- `sites/rifqi-nadzhifah-game/dist/`: existing static game (HTML/CSS/vanilla JS/Canvas 2D). Stays independent; talks to Laravel only through `/api/v1` JSON with a tiny `js/api.js` (Phase 3). Never imports React/Inertia/Tailwind/dashboard code.
- `backend/`: one Laravel 13 application (modular monolith) containing the guest JSON API, the admin dashboard (React + TypeScript + Inertia from the official React starter kit), Fortify admin auth, database queue worker and scheduler.
- `e2e/`: Playwright regression (game) and integration tests. `deployment/`: production Docker/Nginx assets (Phase 8 only). Root `compose.yaml` + `docker/dev/`: local development only (see LOCAL_DEV.md).
- PHP 8.5, MariaDB 11.4 LTS (InnoDB, `utf8mb4_unicode_ci`, strict mode, UTC connection timezone). Eloquent with explicit `DB::transaction()` + `lockForUpdate()` where invariants span rows. No BLOBs in DB: files on Laravel filesystem disks. Single app instance initially. No Redis/Octane/Horizon; cache, session, queue and rate limiter use the database driver.
- Same-origin: Nginx serves the game at `/`, proxies `/api/v1/*` and `/admin/*` to PHP-FPM. Guest and admin use **different cookies and guards** (see Sessions). Local dev: `php artisan serve` inside Docker serves both the API/dashboard and (dev only) the game directory so the origin is identical. No credentialed wildcard CORS; CORS stays disabled because everything is same-origin.

## Code layout (inside backend/)
`app/Http/Controllers/Api/V1/*` thin controllers · `app/Http/Requests` Form Requests · `app/Http/Resources` API Resources · `app/Actions/*` only for multi-step transactional logic (e.g. `CreateGuestProfile`) · `app/Policies` · `app/Http/Middleware` (guest session, security headers, admin 2FA gate) · `app/Models` · `database/migrations` · `resources/js/{components,layouts,pages}` dashboard. Domains grouped by folder name (`Guest`, `Admin`, later `Memory`, `Gift`, `Content`) rather than separate packages.

## Sessions and identity
- **Admin:** Laravel `web` guard + Fortify, database session driver, cookie `jb_admin_session`, `HttpOnly`, `Secure` in production, `SameSite=Lax`, path `/`. Session regenerated on login and after 2FA, idle timeout and absolute lifetime configured, "log out other devices" revokes all `sessions` rows for the user. Every dashboard route requires `auth` + confirmed 2FA middleware; no registration route.
- **Guest:** separate opaque cookie `jb_guest` (random 256-bit token, only its SHA-256 hash stored in `browser_sessions.token_hash`), `HttpOnly`, `Secure` in production, `SameSite=Lax`, never readable by JS, never in URLs. Not the Laravel session, so admin and guest state can never mix. CSRF for guest writes: same-origin `Origin`/`Sec-Fetch-Site` check + double-submit token (`X-CSRF-Token` header must match a server-issued token tied to the guest session). Guest IDs are random ULIDs for references only; authority always comes from the cookie → session → owned profile.
- A browser session may create at most 3 profiles, enforced inside a transaction that locks the `browser_sessions` row (`SELECT … FOR UPDATE`) before counting. Deleting a profile does not refund quota (counter column). Refresh reuses the cookie; an unknown/expired cookie creates a new session honestly.

## Logical tables (MariaDB, InnoDB)
Implemented in Phase 1 (✔) or designed for later phases (◻, created by that phase's migration — no empty fake features):
- ✔ `users` (admin accounts: name, username UNIQUE, email UNIQUE, password Argon2id, role enum owner/developer, `two_factor_secret` encrypted, `two_factor_recovery_codes` encrypted, `two_factor_confirmed_at`, status), ✔ `sessions` (database session store), ✔ `password_reset_tokens`, ✔ `cache`, `cache_locks`, ✔ `jobs`, `job_batches`, `failed_jobs`.
- ✔ `browser_sessions` (id ULID, token_hash UNIQUE, profiles_created, created_at, last_seen_at, expires_at, blocked_at).
- ✔ `guest_profiles` (id ULID, browser_session_id FK, display_name, avatar enum, created_at, updated_at; index session).
- ✔ `audit_logs` (actor_type, actor_id, action, target_type, target_id, ip, user_agent hash, redacted metadata JSON, created_at; indexes action/time, actor/time).
- ✔ `idempotency_keys` (scope, key, request_hash, status, response_code, response_body JSON, expires_at, UNIQUE scope+key). Reuse with a different request hash → 409.
- ✔ `wedding_settings` (key UNIQUE, typed JSON value, updated_by, timestamps) — e.g. `rsvp.max_party_size` default 5.
- ✔ Phase 2: `rsvps` (guest_profile_id UNIQUE, respondent_name, status enum attending/not_attending/undecided, party_size tinyint, last_updated_by, updated_by_admin_id), `rsvp_history` (append-only), profile/session blocking columns (`blocked_at`, `blocked_by`, `block_reason`), `guest_profiles.name_key` + `last_seen_at`, `browser_sessions.is_demo`, settings rows `guest.max_profiles`, `rsvp.enabled`, `event.expected_guests`.
- ◻ Phase 3: `game_runs`, `station_progress` (UNIQUE run+station).
- ◻ Phase 4: `memories` (guest_profile_id + kind UNIQUE, active_version_id, successful_count), `memory_versions` (storage key, mime, bytes, duration_ms, sha256, text), `submission_attempts`, `storage_reservations`.
- ◻ Phase 5: `gifts` (source enum gateway/manual/cash, amount_gross/fee/net BIGINT rupiah, status, anonymous, provider_order_id UNIQUE, provider_transaction_id UNIQUE NULL, environment enum mock/sandbox/live), `gift_events` (append-only, dedupe key UNIQUE), `gift_corrections`, `payout_records`, `recipient_account_changes` (approval workflow).
- ◻ Optional: `checkins` (guest_profile_id UNIQUE, token_hash, actual_count, admin_id), `checkin_corrections`.
- ◻ Phase 6: `content_revisions` (state draft/published/archived, typed JSON, author, published_at), `content_assets`.
Money: unsigned BIGINT rupiah. Timestamps stored UTC (`DB_TIMEZONE=+00:00`, `APP_TIMEZONE=UTC`), displayed `Asia/Jakarta`.

## API contract (`/api/v1`, JSON)
Error envelope everywhere: `{ "code", "message", "requestId", "fieldErrors"? }` with 401/403/404/409/413/422/429/503. Every response carries `X-Request-Id`. Pagination caps 100, allowlisted sort.
- Phase 1: `GET /health` (status + db reachability only), `POST /session` (create or resume; returns csrf token, no secrets), `GET /profiles`, `POST /profiles` (Idempotency-Key supported), `POST /profiles/{id}/select`, `GET /me`, `PATCH /me`.
- Phase 2: `GET /me/rsvp` (+ meta enabled/maxPartySize), `PUT /me/rsvp` (idempotent upsert, Idempotency-Key optional, 409 RSVP_CLOSED, 403 PROFILE_BLOCKED/SESSION_BLOCKED).
- Phase 3: `GET /me/progress`, `POST /me/progress/visit`, `POST /me/replay`, `GET /content/published`.
- Phase 4: `GET /me/memories`, `PUT /me/memories/{kind}`, `GET /me/submissions/{key}`. Phase 5: `POST /me/gifts`, `GET /me/gifts/{id}`, `POST /me/manual-gifts`, `POST /webhooks/{provider}` (signature verified, CSRF-exempt, idempotent).
- Admin: Inertia pages under `/admin/*` protected by `auth` + 2FA gate + a Policy per route (`can:`): `/admin` overview, `/admin/guests` (+`/{profile}`, block/unblock, `PUT /{profile}/rsvp`), `/admin/sessions/{session}/block`, `/admin/rsvps`, `/admin/wedding-settings`, `/admin/audit-log`, `/admin/reports`; CSV exports under `/admin/exports/*` need recent password confirmation and are audited. Range streaming and ZIP downloads authorized per request and audited.

## Upload transaction (Phase 4, unchanged requirements)
MediaRecorder with `isTypeSupported` negotiation, audio 10 s ≤100 000 B, video 5 s 480p ≤500 000 B, preview/redo, IndexedDB draft with TTL, Idempotency-Key retries. Server: reserve quota/disk inside a transaction, stream to a random temp file on the private disk, run `ffprobe` via Symfony Process (argument array, timeout, no shell) to verify container/codec/duration, then commit slot/version/idempotency atomically and rename. Previous file kept until commit. Failed attempts never consume quota. Optional FFmpeg fallback compression runs only as a bounded database-queue job, disabled by default. Private disk `storage/app/private/media` never linked publicly; playback via authorized controller with Range support, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. ZIP export streamed (STORE) or built by a queue job with size/time limits.

## Payments (Phase 5)
`PaymentProvider` interface (`createOrder`, `fetchStatus`, `verifyWebhook`) with `MockProvider` (dev, visibly labeled) and `MidtransSandboxProvider`; live disabled by config ceiling until written merchant eligibility. State machine pending→paid/failed/expired/refunded with allowlisted transitions, server-side status re-fetch, amount/currency/order checks, `gift_events` dedupe. Manual transfer claims stay pending until reconciled by an admin against a bank statement; cash entries by admin; corrections append-only. Gross/fee/net/settlement stored separately; unknown shown as unknown.

## Ops and security
`.env.example` only placeholders; app refuses to boot in production with debug on, missing key, or insecure cookies (boot-time env validation). Security headers + CSP middleware, trusted proxies configured explicitly, request size limits at Nginx and PHP, rate limiters per route (guest session + IP with shared-NAT tolerance; admin login/2FA by username+IP). Turnstile verified server-side when configured. Logs JSON-structured with redaction of passwords, tokens, cookies, TOTP codes, recovery codes and payment secrets. `composer audit` + `npm audit` in CI/local checks. Backups: `mariadb-dump --single-transaction` + media manifest, encrypted, stored off-VPS, restore drill. Production: Docker Compose (Nginx, PHP-FPM + OPcache, MariaDB, one queue worker, scheduler), non-root containers, resource proposal ≈1 vCPU / 2 GB / 5–10 GB to be validated by VPS audit and load tests. No 100% security promises.
