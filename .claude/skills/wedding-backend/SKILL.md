---
name: wedding-backend
description: Implement Fastify/TypeScript APIs, SQLite schema and guest state correctly.
---

# wedding-backend

Read ARCHITECTURE.md and PRODUCT.md. Verify supported dependencies, strict schema, migration and rollback plan; foreign keys/WAL/short transactions, atomic 3-profile quota and guest-scoped access. Use typed errors, CSRF, request limits, idempotency and unique constraints. Server authoritative for progression and quotas. Test concurrent requests, cross-guest IDOR, malformed input, replay and database busy handling. No global guest list to public, no secrets in logs. Implement vertical slice with tests, OpenAPI and STATUS update.
