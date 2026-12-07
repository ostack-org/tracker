#!/bin/sh
# Copies the committed src/ of ostack core and ui, without tests, into
# web/vendor/. Run with `make vendor`; CORE_DIR and UI_DIR override the
# sibling checkouts.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/vendor"
: > "$tmp/vendor/VERSIONS"
for name in core ui; do
  if [ "$name" = core ]; then repo=${CORE_DIR:-../core}; else repo=${UI_DIR:-../ui}; fi
  if [ -n "$(git -C "$repo" status --porcelain)" ]; then
    echo "$repo has uncommitted changes: commit them first" >&2
    exit 1
  fi
  mkdir "$tmp/$name" "$tmp/vendor/$name"
  git -C "$repo" archive HEAD src LICENSE | tar -x -C "$tmp/$name"
  cp -R "$tmp/$name/src/." "$tmp/$name/LICENSE" "$tmp/vendor/$name/"
  find "$tmp/vendor/$name" -name '*.test.js' -delete
  echo "$name $(git -C "$repo" rev-parse HEAD)" >> "$tmp/vendor/VERSIONS"
done
rm -rf web/vendor
mv "$tmp/vendor" web/vendor
cat web/vendor/VERSIONS
