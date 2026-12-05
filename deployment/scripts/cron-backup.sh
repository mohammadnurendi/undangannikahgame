#!/bin/sh
# Nightly encrypted backup of every RUNNING Jalan Berdua stage (production, staging), then a restore-readiness check:
# checksums, the DB dump decrypts and is complete, the storage archive decrypts and lists. Logs to backups/backup.log.
# Installed for the deploy user only (VPS clock is WIB):  15 3 * * * sh $HOME/jalan-berdua/app/deployment/scripts/cron-backup.sh
set -u
ROOT="$HOME/jalan-berdua"
LOG="$ROOT/backups/backup.log"
mkdir -p "$ROOT/backups"
exec >>"$LOG" 2>&1
exec 9>"$ROOT/backups/.lock"
flock -n 9 || { echo "$(date -u +%FT%TZ) skip: previous backup still running"; exit 0; }
cd "$ROOT/app" || exit 1

free_kb=$(df -Pk "$ROOT/backups" | awk 'NR==2 {print $4}')
[ "$free_kb" -gt 3000000 ] || { echo "$(date -u +%FT%TZ) FAILED: less than 3 GB free disk, no backup made"; exit 1; }

dec() { openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass "file:$1" -in "$2"; }
status=0
for stage in production staging; do
  pass="$HOME/.jb-backup-pass-$stage"
  image=$(docker inspect -f '{{.Config.Image}}' "jalan-berdua-$stage-app-1" 2>/dev/null) || continue
  [ -r "$pass" ] || { echo "$(date -u +%FT%TZ) $stage FAILED: no passphrase file"; status=1; continue; }
  # RELEASE/WEB_PORT only satisfy compose interpolation; backup.sh execs into the running containers.
  prefix=$(STAGE=$stage RELEASE=${image##*:} WEB_PORT=0 BACKUP_PASSPHRASE_FILE=$pass sh deployment/scripts/backup.sh | tail -1)
  if [ ! -f "$prefix.sha256" ]; then echo "$(date -u +%FT%TZ) $stage FAILED: backup.sh"; status=1; continue; fi
  ok=yes
  (cd "$(dirname "$prefix")" && sha256sum -c --quiet "$(basename "$prefix").sha256") || ok="no (checksum)"
  dec "$pass" "$prefix.db.sql.gz.enc" | gzip -dc | tail -1 | grep -q "Dump completed" || ok="no (database dump)"
  dec "$pass" "$prefix.storage.tar.gz.enc" | tar -tzf - >/dev/null || ok="no (storage archive)"
  echo "$(date -u +%FT%TZ) $stage $prefix verified=$ok db=$(stat -c %s "$prefix.db.sql.gz.enc")B storage=$(stat -c %s "$prefix.storage.tar.gz.enc")B"
  [ "$ok" = yes ] || status=1
done
exit $status
