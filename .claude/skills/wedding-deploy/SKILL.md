---
name: wedding-deploy
description: Prepare deployment and rollback checklist; never modify production without approval.
---

# wedding-deploy

Phase 8 only after explicit user approval. Read-only SSH audit and identify existing proxy, services/ports, OS, CPU/RAM/disk and Docker; no secrets or full env dumps. Confirm domain, DNS, HTTPS, Cloudflare rules, merchant approval, backups and consent. Use isolated nonroot containers/network/volumes and local bind ports; no replacing host proxy blindly; validate nginx config, rollback existing files, protect other sites. Resource caps proposal 1vCPU/2GB combined, storage quotas and measured headroom. Encrypted external backup, SQLite consistent backup and media manifest, restore drill, logs/health. Staging smoke, approved production rollout and rollback. Do not SSH, install or deploy until approved.
