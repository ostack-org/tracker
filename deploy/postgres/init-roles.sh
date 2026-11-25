#!/bin/sh
# Runs once, when the Postgres volume is first created.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v app="$SYNCROOM_APP_PASSWORD" -v auth="$SYNCROOM_AUTH_PASSWORD" <<'SQL'
CREATE ROLE syncroom_app LOGIN PASSWORD :'app';
CREATE ROLE syncroom_auth LOGIN PASSWORD :'auth';
SQL
