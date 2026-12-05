#!/bin/sh
# Restore ONE stage from an encrypted backup made by backup.sh. Destructive: replaces the database and the
# private storage of that stage. Usage:
#   STAGE=staging BACKUP_PASSPHRASE_FILE=… deployment/scripts/restore.sh /var/backups/jalan-berdua/staging/<STAMP> --yes-replace-staging
set -eu
: "${STAGE:?set STAGE}"
PREFIX="${1:?backup prefix, e.g. /var/backups/jalan-berdua/staging/20270101T000000Z}"
[ "${2:-}" = "--yes-replace-$STAGE" ] || { echo "Refusing: add --yes-replace-$STAGE to confirm" >&2; exit 1; }
PASS="${BACKUP_PASSPHRASE_FILE:?set BACKUP_PASSPHRASE_FILE}"
DC="docker compose -f deployment/compose.yaml"
dec() { openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass "file:$PASS" -in "$1"; }

( cd "$(dirname "$PREFIX")" && sha256sum -c "$(basename "$PREFIX").sha256" )
# Stop writers first so nothing changes while restoring; the database keeps running.
$DC stop web app queue scheduler
dec "$PREFIX.db.sql.gz.enc" | gunzip | $DC exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot "$MARIADB_DATABASE"'
dec "$PREFIX.storage.tar.gz.enc" | $DC run --rm --no-deps -T --entrypoint sh app -c 'rm -rf /app/storage/app/* && tar -C /app/storage -xzf -'
$DC up -d
echo "restored $PREFIX"
