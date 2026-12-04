---
name: wedding-security
description: Threat model, audit and harden Fortify auth, policies, guest endpoints, media and financial data in Laravel.
---

# wedding-security

Read ARCHITECTURE.md; use OWASP ASVS and the Cheat Sheet Series. Map trust boundaries and assets, enumerate abuse cases. Admin: Fortify with registration/passkeys disabled, Argon2id (`HASH_DRIVER=argon2id`), mandatory confirmed TOTP before any dashboard route, encrypted 2FA secret, single-use encrypted recovery codes, TOTP replay protection — verify each in vendor code and prove with tests, never assume the starter kit does it. Session regenerate on login/2FA, idle + absolute expiry, revoke all sessions, password confirmation (reauth) for sensitive actions, rate limits for login/2FA/recovery, audit log. Separate guest cookie/guard from admin session. Policies on every model access incl. range/download/export routes; CSRF (Laravel token for admin, Origin + header token for guest JSON); security headers + CSP middleware; trusted proxies explicit; request size limits; no `storage:link` for private disks; safe error responses (no stack traces when `APP_DEBUG=false`); log redaction of passwords, tokens, cookies, codes, payment secrets. Turnstile verified server-side, shared-IP tolerance, no device fingerprint. `composer audit` and `npm audit`. Test denied access and misuse with local fixtures; report severity, evidence, remediation and retest. Never promise perfect security or disable checks to pass tests.
