#!/bin/sh
set -e

# The key is stored as base64. In kong.yml it must be one line with \n in it.
key=$(echo "$JWT_PUBLIC_KEY" | base64 -d | awk '{ printf "%s\\\\n", $0 }')
sed -e "s|\${AUTH_URL}|$AUTH_URL|" -e "s|\${QUIZ_URL}|$QUIZ_URL|" -e "s|\${JWT_PUBLIC_KEY}|$key|" /kong.yml > "$KONG_DECLARATIVE_CONFIG"

# The same steps as in the image's own start script, but that one first checks hundreds of settings we don't use.
# This matters online, where a visitor waits for the start when nobody was there for a while.
kong prepare -p "$KONG_PREFIX"
rm -f "$KONG_PREFIX"/sockets/*
exec /usr/local/openresty/nginx/sbin/nginx -p "$KONG_PREFIX" -c nginx.conf
