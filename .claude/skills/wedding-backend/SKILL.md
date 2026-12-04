---
name: wedding-backend
description: Implement Laravel APIs, Eloquent models, MariaDB migrations and guest state correctly.
---

# wedding-backend

Read ARCHITECTURE.md, DECISIONS.md and PRODUCT.md. Laravel 13 / PHP 8.5 / MariaDB 11.4 (InnoDB, utf8mb4, UTC). Thin controllers under `Api/V1`; validate with Form Requests, shape output with API Resources, authorize with Policies/middleware; put multi-step transactional logic in small action classes, nothing more. Migrations with foreign keys, unique constraints and indexes for real queries; reversible `down()`. Use `DB::transaction()` + `lockForUpdate()` for invariants (3-profile quota, one active memory, payment transitions); short transactions, retry on deadlock. Server authoritative for progression and quotas; guest data always scoped through the guest session → owned profile (no IDs from the client as authority). Consistent error envelope `{code,message,requestId,fieldErrors}`, Idempotency-Key for retryable writes, rate limiters, CSRF. Money unsigned BIGINT rupiah. Test with PHPUnit against MariaDB (separate testing DB): concurrency with real parallel processes, cross-guest IDOR, malformed input, replay, lock waits. No global guest list to the public, no secrets in logs. Deliver a vertical slice with tests and a STATUS update.
