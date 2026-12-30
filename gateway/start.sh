#!/bin/sh
set -e

# The key is stored as base64. In kong.yml it must be one line with \n in it.
key=$(echo "$JWT_PUBLIC_KEY" | base64 -d | awk '{ printf "%s\\\\n", $0 }')
sed -e "s|\${AUTH_URL}|$AUTH_URL|" -e "s|\${QUIZ_URL}|$QUIZ_URL|" -e "s|\${JWT_PUBLIC_KEY}|$key|" /kong.yml > "$KONG_DECLARATIVE_CONFIG"

if [ -n "$VERCEL" ]; then
  # Every request arrives through Vercel, which puts the visitor's address in this header and overwrites faked ones.
  # Without this, Kong sees one address for everybody and all visitors share one rate limit.
  export KONG_TRUSTED_IPS=0.0.0.0/0,::/0 KONG_REAL_IP_HEADER=X-Real-IP
fi

exec /docker-entrypoint.sh kong docker-start
