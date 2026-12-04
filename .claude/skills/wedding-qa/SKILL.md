---
name: wedding-qa
description: Run functional regression, integration, browser and abuse-case tests and gate releases.
---

# wedding-qa

Read ROADMAP.md. Build test matrix with normal and edge cases; use Node test/Vitest and Playwright where appropriate, fake data and isolated DB/storage. Include admin MFA, guest quota, sequential game, RSVP, recording permissions, actual MIME/size/duration, retry/idempotency, private stream, zip, payments, CMS and accessibility. Verify UI against actual API, no fake success. Test mobile emulation and disclose real-device coverage. Execute tests and record commands, pass/fail/not-run, screenshots and defects. Block release on unresolved critical/high risks. Never test live money or load-test production without authorization.
