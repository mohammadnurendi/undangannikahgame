---
name: wedding-qa
description: Run PHPUnit, Playwright, security and regression tests and gate releases.
---

# wedding-qa

Read ROADMAP.md. Build a test matrix with normal and edge cases. Backend: PHPUnit (`php artisan test`) against the MariaDB testing database in Docker, never production; real parallel processes for concurrency/locking; fake data only. Frontend: `npm run types`, lint, build. Browser: Playwright for the game regression (360×640, 390×844, 844×390, desktop) and dashboard flows. Static checks: Pint, Larastan/PHPStan, `composer audit`, `npm audit`. Cover admin Google sign-in (whitelisted link, sub match, unknown/unverified/other-sub rejection, invalid state, cancel, no token storage, rate limit, re-auth with same sub), dev-login environment locks, password fallback 2FA (enroll, wrong/expired/replayed TOTP, single-use recovery), session fixation/rotation/revocation, CSRF, rate limits, guest quota, IDOR, sequential game, RSVP, recording permissions, actual MIME/size/duration, retry/idempotency, private stream, ZIP, payments, CMS and accessibility. Verify UI against the actual API, no fake success. Disclose real-device coverage. Record commands and PASS/FAIL/SKIPPED, screenshots and defects. Block release on unresolved critical/high risks. Never test live money or load-test production without authorization.

Phase 4 additions: `php artisan test --group=network` (live Turnstile testing keys, skipped offline); media tests need ffmpeg in the image; Playwright projects `game-memories-*` launch Edge/Chromium with fake camera/mic, `admin-memories` covers playback/flags/ZIP; `game-size` asserts the recorder is not in the initial download. Run `npm run build` before admin E2E (stale bundles hide new UI). Report fake-device recordings as such.
