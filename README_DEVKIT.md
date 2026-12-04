# Jalan Berdua — Claude Code Dev Kit

Planning/handoff kit for the `undangannikahgame` repository, now versioned on branch `RendiGantengBanget/jalan-berdua-project-setup`. Contents: `CLAUDE.md` (engineering contract), `START_CLAUDE.md` (resume prompt), `docs/wedding/` (product, architecture, decisions, design, roadmap, status, local dev) and `.claude/skills/` (local Markdown skills — not external plugins or executable software; no hooks or remote execution configured).

Stack (DECISIONS.md): Laravel 13 + PHP 8.5 + MariaDB 11.4 LTS, official React starter kit (Inertia/React/TypeScript/Tailwind/shadcn), Fortify 2FA, database queue, PHPUnit, Playwright, Docker Compose. The game stays static in `sites/rifqi-nadzhifah-game/dist/`.

Start: open a terminal at the repo root, run `git status`, start Docker Desktop, then `claude` and paste `START_CLAUDE.md`. Local run instructions: `docs/wedding/LOCAL_DEV.md`. If the CLI does not discover a skill, ask it to read the matching `SKILL.md` directly.

Reference docs to verify during implementation: https://laravel.com/docs (or github.com/laravel/docs 13.x) ; https://github.com/laravel/react-starter-kit ; https://github.com/laravel/fortify ; https://www.php.net/supported-versions.php ; https://mariadb.org/about/#maintenance-policy ; https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder ; https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API ; https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ ; https://cheatsheetseries.owasp.org/ ; https://owasp.org/www-project-application-security-verification-standard/ ; https://docs.midtrans.com/ . Official provider requirements and APIs may change; confirm before live payment. Merchant owner name and payout account must match current Midtrans individual guidance; gift eligibility not confirmed.

Proposed defaults requiring confirmation before launch: retention/privacy notice, storage 5–10 GB, app budget ≈1 vCPU/2 GB RAM, draft TTL 24 h, default RSVP limit 5, gift merchant approval, actual domain and VPS audit.
