---
name: wedding-security
description: Threat model, audit and harden authentication, guest endpoints, media and financial data.
---

# wedding-security

Read ARCHITECTURE.md; use OWASP cheat sheets as current reference. Map trust boundaries and assets, enumerate abuse cases; enforce admin Argon2id/TOTP, encrypted secret, hashed recovery, session separation/rotation, CSRF, rate limits and reauth for finance. Check all server authorization incl private range/download/export, XSS, SQL injection, file traversal, upload validation, proxy headers, CSP, cache, logs and Git secrets. Turnstile verify server-side, shared-IP tolerance, no device fingerprint. Test denied access and misuse in local fixtures; report severity, evidence, remediation and retest. Do not make promises of perfect security or disable checks to pass tests.
