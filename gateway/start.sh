#!/bin/sh
set -e

# The key is stored as base64. In kong.yml it must be one line with \n in it.
key=$(echo "$JWT_PUBLIC_KEY" | base64 -d | awk '{ printf "%s\\\\n", $0 }')
sed -e "s|\${AUTH_URL}|$AUTH_URL|" -e "s|\${QUIZ_URL}|$QUIZ_URL|" -e "s|\${JWT_PUBLIC_KEY}|$key|" /kong.yml > "$KONG_DECLARATIVE_CONFIG"

exec /docker-entrypoint.sh kong docker-start
