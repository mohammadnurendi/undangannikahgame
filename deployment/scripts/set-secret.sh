#!/bin/sh
# Prompts (hidden) for ONE secret and writes it into the stage env file. Nothing is echoed or logged.
# Usage from your own terminal:  ssh -t <user>@<vps> '~/jalan-berdua/app/deployment/scripts/set-secret.sh staging TURNSTILE_SECRET_KEY'
set -eu
STAGE="${1:?staging|production}" KEY="${2:?KEY}"
case "$STAGE" in staging|production) ;; *) echo "stage must be staging or production" >&2; exit 1;; esac
case "$KEY" in
  GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|TURNSTILE_SITE_KEY|TURNSTILE_SECRET_KEY|MIDTRANS_SERVER_KEY|MIDTRANS_SIGNATURE_SECRET_KEY|MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS) FILE="$STAGE.env" ;;
  TUNNEL_TOKEN) FILE="$STAGE.tunnel.env" ;;
  *) echo "unknown key $KEY" >&2; exit 1 ;;
esac
cd "$(dirname "$0")/../env"
[ -e "$FILE" ] || { echo "run init-env.sh $STAGE first" >&2; exit 1; }
grep -q "^$KEY=" "$FILE" || { echo "$KEY is not used in $FILE" >&2; exit 1; }
printf '%s (input hidden): ' "$KEY"; stty -echo; IFS= read -r VALUE; stty echo; printf '\n'
# Cloudflare shows the token inside a whole "docker run … --token <token>" command: keep only the token.
VALUE=$(printf '%s' "${VALUE##*--token }" | tr -d '\r' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
[ -n "$VALUE" ] || { echo "empty, nothing changed" >&2; exit 1; }
umask 077
K="$KEY" V="$VALUE" awk 'BEGIN{FS=OFS="="} $1==ENVIRON["K"] {print $1"="ENVIRON["V"]; next} {print}' "$FILE" > "$FILE.tmp" && mv "$FILE.tmp" "$FILE"
chmod 600 "$FILE"
echo "$KEY saved in $FILE"
