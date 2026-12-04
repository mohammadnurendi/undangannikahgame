---
name: wedding-release-review
description: Review the finished phase for completeness, risks, scope drift and handoff.
---

# wedding-release-review

Compare changes against accepted PRODUCT and current phase acceptance, git diff, tests, security and design. Check no broken original game, no mocks in production, no live credentials, no data leak. Verify documentation/setup, lockfile and migration rollback. Review unverified assumptions; update STATUS.md with changed files, actual commands, results, blockers and next step. Ask user to approve next phase; stop. Use concise evidence-based report, not generic claims.
