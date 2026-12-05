#!/bin/sh
# Encrypted backup of ONE stage: database (consistent InnoDB snapshot) + private storage (memories, CMS media).
# Usage (on the VPS, from the repository root): STAGE=production deployment/scripts/backup.sh
# Needs: BACKUP_PASSPHRASE_FILE (chmod 600, kept OFF this VPS as well, e.g. in the owner's password manager),
#        BACKUP_DIR (default /var/backups/jalan-berdua). Copy the result off the VPS (see DEPLOY_RUNBOOK.md).
set -eu
: "${STAGE:?set STAGE}"
PASS="${BACKUP_PASSPHRASE_FILE:?set BACKUP_PASSPHRASE_FILE}"
[ -r "$PASS" ] || { echo "passphrase file not readable" >&2; exit 1; }
DIR="${BACKUP_DIR:-/var/backups/jalan-berdua}/$STAGE"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DC="docker compose -f deployment/compose.yaml"
umask 077
mkdir -p "$DIR"
enc() { openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -md sha256 -pass "file:$PASS" -out "$1"; }

# Password only via the container's environment (never on a command line).
$DC exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot --single-transaction --quick --routines --triggers --hex-blob "$MARIADB_DATABASE"' \
  | gzip -6 | enc "$DIR/$STAMP.db.sql.gz.enc"
$DC exec -T app tar -C /app/storage -czf - app | enc "$DIR/$STAMP.storage.tar.gz.enc"

( cd "$DIR" && sha256sum "$STAMP".*.enc > "$STAMP.sha256" )
# Refuse to report success for an empty/broken dump.
[ "$(stat -c %s "$DIR/$STAMP.db.sql.gz.enc")" -gt 1024 ] || { echo "database backup too small" >&2; exit 1; }
find "$DIR" -type f -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
echo "$DIR/$STAMP"
