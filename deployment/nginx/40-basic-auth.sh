#!/bin/sh
# Writes the Basic Auth credentials (hash only) for staging. Fail closed: if auth is requested but no
# credentials were provided, the container refuses to start instead of serving staging openly.
set -eu
if [ "${BASIC_AUTH:-off}" = "off" ]; then
  : > /tmp/htpasswd
  exit 0
fi
[ -n "${BASIC_AUTH_HTPASSWD_B64:-}" ] || { echo "BASIC_AUTH is on but BASIC_AUTH_HTPASSWD_B64 is empty" >&2; exit 1; }
printf '%s' "$BASIC_AUTH_HTPASSWD_B64" | base64 -d > /tmp/htpasswd
grep -q ':' /tmp/htpasswd || { echo "invalid htpasswd" >&2; exit 1; }
chmod 600 /tmp/htpasswd
