#!/bin/sh
# Release-critical checks on an ISOLATED "loadtest" stack (own project, volumes, network; Turnstile testing keys),
# never against staging/production data. Usage on the VPS: RELEASE=<sha> sh deployment/loadtest/release-check.sh
# Steps: start → smoke/security → k6 10/50/100 VUs → memory → encrypted backup → drop DB → restore → compare → down -v
set -u
: "${RELEASE:?set RELEASE}"
export STAGE=loadtest WEB_PORT=18090 FASTCGI_HTTPS=off ROBOTS_TAG="noindex, nofollow"
DC="docker compose -f deployment/compose.yaml"
URL=http://127.0.0.1:$WEB_PORT
NET=jalan-berdua-loadtest_front
say() { printf '\n== %s\n' "$*"; }
sql() { $DC exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -N "$MARIADB_DATABASE" -e "$0"' "$1"; }
counts() { sql "SELECT (SELECT COUNT(*) FROM guest_profiles),(SELECT COUNT(*) FROM rsvps),(SELECT COUNT(*) FROM memories),(SELECT COUNT(*) FROM content_sections)"; }

say start
$DC up -d mariadb >/dev/null 2>&1
$DC run --rm app php artisan migrate --force 2>&1 | tail -1
$DC up -d >/dev/null 2>&1
health() { $DC exec -T web wget -qO- http://127.0.0.1:8080/api/v1/health >/dev/null 2>&1; }
for i in $(seq 40); do health && break; sleep 2; done
health && echo "health OK (inside web container)" || { echo "health FAILED"; $DC logs --tail 30 app web; exit 1; }

say smoke
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
echo "game /: $(code $URL/)  published.js: $(code $URL/api/v1/content/published.js)  admin login: $(code $URL/admin/login)"
echo "health from outside the container (expect 403): $(code $URL/api/v1/health)"
echo "hidden/.env: $(code $URL/.env)  /index.php: $(code $URL/index.php)  /build/manifest.json: $(code $URL/build/manifest.json)"
head -c 2000000 /dev/zero > /tmp/jb-2mb.bin
echo "2 MB body to /api/v1/session (expect 413): $(code -X POST --data-binary @/tmp/jb-2mb.bin $URL/api/v1/session)"
echo "2 MB body to CMS upload route without login (expect 302/401/419, not 413): $(code -X POST --data-binary @/tmp/jb-2mb.bin $URL/admin/content-assets)"
rm -f /tmp/jb-2mb.bin
curl -sI "$URL/" | grep -iE '^(content-security-policy|permissions-policy|x-frame-options|x-content-type-options|strict-transport-security|x-robots-tag|cache-control|server):' | cut -c1-110
curl -sI "$URL/api/v1/me" | grep -iE '^(content-security-policy|cache-control|x-frame-options|x-robots-tag):' | cut -c1-110
echo "gzip js: $(curl -s -H 'Accept-Encoding: gzip' -o /dev/null -w '%{size_download}' $URL/js/app.js) B (raw $(curl -s -o /dev/null -w '%{size_download}' $URL/js/app.js) B)"

for stage in "10 200" "50 2000" "100 300"; do
  set -- $stage
  say "k6 VUS=$1 ITERATIONS=$2"
  docker run --rm -i --cpus 1 --memory 512m --network $NET -e BASE_URL=http://web:8080 -e VUS=$1 -e ITERATIONS=$2 grafana/k6:1.0.0 run --quiet - < deployment/loadtest/guests.js 2>&1 \
    | grep -E "checks_succeeded|checks_failed|http_req_failed|http_req_duration|kind:api|kind:static|iterations\.|vus_max|✗|ERRO|thresholds" | head -20
  docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}' | grep jalan-berdua-loadtest
done

say "php-fpm worker RSS (kB)"
$DC exec -T app sh -c 'for p in /proc/[0-9]*; do n=$(cat $p/comm 2>/dev/null); [ "$n" = php-fpm ] && grep VmRSS $p/status; done' | awk '{s+=$2; n++; if ($2>m) m=$2} END {print "workers="n, "max="m, "avg="int(s/n)}'
echo "slow queries (>0.5 s): $($DC exec -T mariadb sh -c 'grep -c "^# Query_time" /var/lib/mysql/slow.log 2>/dev/null || echo 0')"

say "backup → drop → restore"
before=$(counts); echo "before: $before"
BACKUP_PASSPHRASE_FILE=$HOME/.jb-backup-pass-loadtest BACKUP_DIR=$HOME/jalan-berdua/backups sh deployment/scripts/backup.sh > /tmp/jb-prefix 2>&1; prefix=$(tail -1 /tmp/jb-prefix); echo "backup: $(ls -1 $prefix.* | wc -l) files, db $(stat -c %s $prefix.db.sql.gz.enc) B, storage $(stat -c %s $prefix.storage.tar.gz.enc) B"
head -c 16 "$prefix.db.sql.gz.enc" | grep -q "^Salted__" && echo "encrypted: yes (openssl salted)"
$DC exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -e "DROP DATABASE $MARIADB_DATABASE; CREATE DATABASE $MARIADB_DATABASE"'
echo "after drop: $(sql 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()') tables"
BACKUP_PASSPHRASE_FILE=$HOME/.jb-backup-pass-loadtest sh deployment/scripts/restore.sh "$prefix" --yes-replace-loadtest 2>&1 | grep -E "OK|restored|FAILED" | head -4
for i in $(seq 40); do health && break; sleep 2; done
after=$(counts); echo "after:  $after"; [ "$before" = "$after" ] && echo "RESTORE MATCH" || echo "RESTORE MISMATCH"

say teardown
$DC down -v >/dev/null 2>&1 && echo "loadtest stack + volumes removed"
rm -rf "$HOME/jalan-berdua/backups/loadtest"
