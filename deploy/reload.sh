#!/usr/bin/env bash
# Applies local changes to the running app: rebuilds the server (Go and
# migrations) and serves web/ from this working tree. Keeps the database and
# files. Afterwards, web-only edits need just a browser reload.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -e .env ] || { echo "No .env here: run 'make env' first." >&2; exit 1; }

make web

port=$(sed -n 's/^HTTP_PORT=//p' .env)
url="http://127.0.0.1:${port:-8080}"
for _ in $(seq 60); do
  if curl -fsS -o /dev/null "$url"; then
    echo "Ready: $url (hard-refresh with Cmd+Shift+R)"
    exit 0
  fi
  sleep 1
done
echo "$url did not answer after 60s. Server log:" >&2
docker compose logs --tail 40 migrate server >&2
exit 1
