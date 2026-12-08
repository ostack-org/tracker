#!/bin/sh
# Deploys the tracker from a tar of the repository on stdin, as the CI deploy
# job sends it over SSH. Installed as /usr/local/bin/tracker-deploy and run as
# the forced command of the deploy key, so that key can do nothing else:
#
#   command="/usr/local/bin/tracker-deploy",restrict ssh-ed25519 AAAA… ci-deploy
#
# The commit's SHA comes as the SSH command (SSH_ORIGINAL_COMMAND) and is kept
# in REVISION. The new copy is unpacked beside the live one, keeps the server's
# own files (.env, Caddyfile, compose.prod.yml), and takes its place; the one
# before stays as $DIR.prev. If it does not build or does not come up ready,
# the one before goes back.
set -eu

DIR=${TRACKER_DIR:-/opt/syncroom}
KEEP=".env Caddyfile compose.prod.yml"

exec 9>/run/tracker-deploy.lock
flock -n 9 || { echo "another deploy is running" >&2; exit 1; }

rev=$(printf %s "${SSH_ORIGINAL_COMMAND:-}" | tr -cd '0-9a-f' | cut -c1-40)
next=$DIR.next
prev=$DIR.prev

rm -rf "$next"
mkdir "$next"
tar -x -m -C "$next"
for f in $KEEP; do cp -p "$DIR/$f" "$next/$f"; done
[ -n "$rev" ] && echo "$rev" >"$next/REVISION"

# Ready means the server answers /readyz from inside the compose network.
ready() {
  i=0
  while [ $i -lt 30 ]; do
    docker compose exec -T caddy wget -q -O /dev/null http://server:8080/readyz 2>/dev/null && return 0
    i=$((i + 1))
    sleep 2
  done
  return 1
}

up() {
  cd "$DIR"
  docker compose up -d --build --remove-orphans && ready
}

rm -rf "$prev"
mv "$DIR" "$prev"
mv "$next" "$DIR"

if ! up; then
  echo "deploy failed: putting the previous version back" >&2
  rm -rf "$DIR.failed"
  mv "$DIR" "$DIR.failed"
  mv "$prev" "$DIR"
  up || echo "the previous version did not come back up either" >&2
  exit 1
fi

# Caddy's Caddyfile is a single-file bind mount, which keeps the file it was
# started with; recreate Caddy only when the file really changed.
if ! docker compose exec -T caddy cat /etc/caddy/Caddyfile | cmp -s - Caddyfile; then
  docker compose up -d --force-recreate caddy
fi

docker image prune -f >/dev/null
echo "deployed ${rev:-unknown revision}"
