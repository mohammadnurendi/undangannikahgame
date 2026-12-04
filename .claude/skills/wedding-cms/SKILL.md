---
name: wedding-cms
description: Implement versioned content management and actual game preview/publish.
---

# wedding-cms

Read content spec and existing config/data/engine mapping. Inventory editable vs engine-only properties. Validate typed content schema, known chapter/station IDs, URL formats, text lengths, event WIB, media limits and permissions. Draft/preview/publish atomic with history rollback; public only published content and allowed assets. Refactor hardcoded names without breaking engine. Handle failed uploads and stale revisions. Bank display changes require owner reauth/approval; no payout settings through ordinary CMS. Test bad values, preview isolation, rollback and cache invalidation.
