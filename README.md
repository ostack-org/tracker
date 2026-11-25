# Syncroom

Agentic-first project tracker. See [documentation/development_roadmap.md](documentation/development_roadmap.md) and [documentation/database_schema.md](documentation/database_schema.md).

## Run

Needs Docker, Go 1.21+ (it downloads the pinned toolchain), make and openssl.

```sh
make env    # writes .env with random secrets
make up     # Postgres, migrations, API on http://127.0.0.1:8080
```

Register the first user with `POST /v1/auth/register`, create an organization with `POST /v1/orgs`, then set `SYNCROOM_ALLOW_REGISTRATION=false` in `.env` and run `make up` again.

## Develop

| Command | Does |
|:--|:--|
| `make test` | Integration tests in a throwaway Postgres |
| `make lint` | gofmt and vet |
| `make generate` | Regenerate `internal/store` from `internal/db/queries` |

- `cmd/syncroomd`: server (`serve`, `migrate`)
- `internal/db`: migrations, tenant transactions
- `internal/auth`: identity; `internal/httpapi`: JSON API

## Tenant isolation

The server uses two restricted database roles and refuses to start with one that bypasses row-level security. `syncroom_app` handles tenant data and must go through `db.InTenant`. `syncroom_auth` handles identity and is the only role that can read credentials. A migration that adds a table must call `protect_tenant_table`; a test fails if it is forgotten.
