FROM kong:3.9.5
# Kong's main process needs root to listen on port 80. The part that handles requests runs as the user "kong".
USER root
COPY kong.yml start.sh /
ENV KONG_DATABASE=off \
    KONG_DECLARATIVE_CONFIG=/tmp/kong.yml \
    KONG_PREFIX=/tmp/kong \
    KONG_PROXY_LISTEN=0.0.0.0:80 \
    KONG_NGINX_DAEMON=off \
    KONG_ADMIN_LISTEN=off \
    KONG_NGINX_WORKER_PROCESSES=1 \
    KONG_MEM_CACHE_SIZE=32m \
    KONG_ANONYMOUS_REPORTS=off \
    KONG_HEADERS=off \
    KONG_PROXY_ACCESS_LOG=/dev/stdout \
    KONG_PROXY_ERROR_LOG=/dev/stderr
# Every request arrives through Vercel, or through nginx in Docker. Both put the visitor's address in this header and
# overwrite faked ones. Without this, Kong sees one address for everybody and all visitors share one rate limit.
ENV KONG_TRUSTED_IPS=0.0.0.0/0,::/0 \
    KONG_REAL_IP_HEADER=X-Real-IP
# When a restarted service is not found at first, look again after a second instead of 30.
ENV KONG_DNS_NOT_FOUND_TTL=1
EXPOSE 80
ENTRYPOINT ["sh", "/start.sh"]
