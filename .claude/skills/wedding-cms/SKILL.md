---
name: wedding-cms
description: Implement versioned content management (Laravel validation, revisions, preview, publish, rollback) driving the real game.
---

# wedding-cms

Read content spec and the game's config/data/engine mapping. Inventory editable vs engine-only properties. Typed content schema validated by Form Requests/validators: known chapter/station IDs, URL allowlists, text lengths, event dates in WIB stored UTC, media limits and permissions. `content_revisions` draft/preview/publish atomic in a transaction with history and rollback; the public `GET /api/v1/content/published` returns only published, secret-free content and allowed public assets (public disk only for invitation assets). Preview renders the actual game with draft content for authenticated admins only. Refactor hardcoded names without breaking the engine. Handle failed uploads and stale revisions (optimistic version check). Bank display changes require owner reauth/approval; no payout settings through ordinary CMS. Test bad values, preview isolation, publish race, rollback and cache invalidation.
