---
name: wedding-deploy
description: Prepare Docker Compose (Nginx, PHP-FPM + OPcache, MariaDB, queue worker) deployment and rollback; never modify production without approval.
---

# wedding-deploy

Phase 8 only after explicit user approval. Read-only SSH audit of the Niagahoster KVM 4 VPS: OS, CPU/RAM/disk, Docker, existing proxy, services/ports and other sites; no secrets or full env dumps. Confirm domain, DNS, HTTPS, Google OAuth client for the production origin (https redirect URI exact match, secret only in server env, WEDDING_DEV_LOGIN unset), Cloudflare rules (no cache for /api, /admin, private media), merchant approval, backups and consent. Compose in `deployment/`: Nginx (game static at `/`, `/api/v1` and `/admin` to PHP-FPM, body size limits, security headers), PHP-FPM 8.5 with OPcache (validate_timestamps=0, sized pm.max_children), MariaDB 11.4 with tuned buffer pool, one `queue:work` worker, scheduler; non-root, local bind ports, isolated network/volumes, resource caps (proposal ≈1 vCPU/2 GB combined, 5–10 GB storage) validated by measurement. Do not replace the host proxy blindly; back up and validate its config. `php artisan config:cache route:cache view:cache`, migrations with backup first. Encrypted off-VPS backups (`mariadb-dump --single-transaction` + media manifest), restore drill, log rotation, health checks. Staging smoke, approved rollout and rollback. Do not SSH, install or deploy until approved.
