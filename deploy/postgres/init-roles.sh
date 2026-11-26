#!/bin/sh
# Runs once, when the Postgres volume is first created.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v app="$APP_DB_PASSWORD" -v auth="$AUTH_DB_PASSWORD" <<'SQL'
CREATE ROLE app_tenant LOGIN PASSWORD :'app';
CREATE ROLE app_identity LOGIN PASSWORD :'auth';
SQL
