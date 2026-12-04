# Jalan Berdua — Claude Code Dev Kit

This is a planning/handoff kit, not an implemented website. Extract CONTENTS into the root of the existing `undangannikahgame` repository (alongside `sites`, `assets`, `_arsip`). Include hidden `.claude` directory. If files already exist, compare and merge deliberately; do not blindly overwrite CLAUDE.md. No credentials, domain or VPS changes needed now. Open terminal at repo root, run `git status`, then `claude`. Paste the text from `START_CLAUDE.md`. Phase 0 only; approve later phases explicitly. Skills are local Markdown instructions, not external plugins or executable software. Claude may load on demand or invoke `/wedding-audit`, `/wedding-ui`, etc. No automatic hooks or remote execution configured. If CLI does not discover them, ask it to read the matching SKILL.md directly.

Suggested Windows PowerShell for existing checkout:
```powershell
cd "F:\path\to\undangannikahgame" # replace with actual path
 git status
 claude
```
If repository not cloned: `git clone https://github.com/mohammadnurendi/undangannikahgame.git` then `cd undangannikahgame`, extract kit there and launch. Do not clone over existing checkout.

Reference docs to verify during implementation: https://code.claude.com/docs/en/skills ; https://code.claude.com/docs/en/memory ; https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder ; https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API ; https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ ; https://cheatsheetseries.owasp.org/ ; https://sqlite.org/wal.html ; https://docs.midtrans.com/docs/bagaimana-cara-mendaftar-menjadi-merchant-midtrans ; https://docs.midtrans.com/docs/hal-yang-perlu-diperhatikan-untuk-menghindari-kendala-saat-proses-aktivasi-akun ; https://docs.midtrans.com/ . Official provider requirements and APIs may change; confirm before live payment. Merchant owner name and payout account must match per current Midtrans individual guidance; gift eligibility not confirmed.

Proposed defaults requiring confirmation before launch: retention/privacy notice, storage 5GB, app budget 1 vCPU/2GB RAM, draft TTL 24h, default RSVP limit 5, gift merchant approval, actual domain and infrastructure. No real tests were executed by this planning kit.
