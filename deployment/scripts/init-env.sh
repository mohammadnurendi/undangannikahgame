#!/bin/sh
# Creates the server-only env files for one stage from the examples and fills the secrets that can be generated
# here (APP_KEY, database passwords, backup passphrase). Never prints a value; never overwrites an existing file.
# Usage (on the VPS, repository root): deployment/scripts/init-env.sh staging|production
set -eu
STAGE="${1:?staging|production}"
case "$STAGE" in staging|production) ;; *) echo "stage must be staging or production" >&2; exit 1;; esac
cd "$(dirname "$0")/../env"
umask 077
rand() { openssl rand -base64 "$1" | tr -d '\n/+=' | cut -c1-"$2"; }
fill() { # fill <file> <KEY> <value>: replaces "KEY=<isi…>" only
  K="$1" V="$2" awk 'BEGIN{FS=OFS="="} $1==ENVIRON["K"] && $2 ~ /^<isi/ {print $1"="ENVIRON["V"]; next} {print}' "$3" > "$3.tmp" && mv "$3.tmp" "$3"
}
for f in "$STAGE.env" "$STAGE.db.env" "$STAGE.tunnel.env"; do
  [ -e "$f" ] && { echo "$f exists, kept"; continue; }
  cp "$f.example" "$f"
done
DB=$(rand 48 40)
fill APP_KEY "base64:$(openssl rand -base64 32)" "$STAGE.env"
fill DB_PASSWORD "$DB" "$STAGE.env"
fill MARIADB_PASSWORD "$DB" "$STAGE.db.env"
fill MARIADB_ROOT_PASSWORD "$(rand 48 40)" "$STAGE.db.env"
chmod 600 "$STAGE".env "$STAGE".db.env "$STAGE".tunnel.env
# Web (Nginx) settings: production never has Basic Auth; staging gets a strong random login (hash only in env).
if [ ! -e "$STAGE.web.env" ]; then
  if [ "$STAGE" = staging ]; then
    U="tamu-$(rand 12 6 | tr 'A-Z' 'a-z')"; P=$(rand 48 28)
    printf 'username: %s
password: %s
' "$U" "$P" > "$HOME/.jb-staging-basic-auth"; chmod 600 "$HOME/.jb-staging-basic-auth"
    H=$(printf '%s:%s
' "$U" "$(printf '%s' "$P" | openssl passwd -6 -stdin)" | base64 -w0)
    printf 'BASIC_AUTH=Staging
BASIC_AUTH_HTPASSWD_B64=%s
' "$H" > "$STAGE.web.env"
    echo "staging Basic Auth created: login in $HOME/.jb-staging-basic-auth"
  else
    printf 'BASIC_AUTH=off
BASIC_AUTH_HTPASSWD_B64=
' > "$STAGE.web.env"
  fi
  chmod 600 "$STAGE.web.env"
fi
PASS="$HOME/.jb-backup-pass-$STAGE"
[ -e "$PASS" ] || { openssl rand -base64 48 > "$PASS"; chmod 600 "$PASS"; echo "backup passphrase created: $PASS (copy it to the owner's password manager)"; }
echo "Still to fill (names only):"
grep -h '=<isi' "$STAGE.env" "$STAGE.db.env" "$STAGE.tunnel.env" | cut -d= -f1 | sed 's/^/  - /' || true
