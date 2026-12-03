#!/bin/sh
set -eu
container=kingbear-git-web-1
target=/usr/share/nginx/html/.well-known/acme-challenge

case "${CERTBOT_TOKEN:-}" in
    ''|*[!a-zA-Z0-9_-]*) exit 1 ;;
esac

case "$1" in
    auth)
        token_file=$(mktemp)
        trap 'rm -f "$token_file"' EXIT
        printf '%s' "$CERTBOT_VALIDATION" > "$token_file"
        chmod 644 "$token_file"
        docker exec "$container" mkdir -p "$target"
        docker cp "$token_file" "$container:$target/$CERTBOT_TOKEN"
        ;;
    cleanup)
        docker exec "$container" rm -f "$target/$CERTBOT_TOKEN"
        ;;
    *) exit 2 ;;
esac
