# Syncroom

Agentic-first task manager. See [documentation/development_roadmap.md](documentation/development_roadmap.md) and [documentation/database_schema.md](documentation/database_schema.md).

## Run

Needs Docker, Go 1.21+ (it downloads the pinned toolchain), make and openssl.

```sh
make env    # writes .env with random secrets
make up     # Postgres, migrations, API on http://127.0.0.1:8080
```

Register the first user with `POST /v1/auth/register`, create an organization with `POST /v1/orgs`, then set `ALLOW_REGISTRATION=false` in `.env` and run `make up` again.

## Develop

| Command | Does |
|:--|:--|
| `make test` | Integration tests in a throwaway Postgres |
| `make lint` | gofmt and vet |
| `make generate` | Regenerate `backend/platform/db/store` from each context's `.sql` queries |

The Go code lives in `backend/`, organized by bounded context. Each context keeps its service, HTTP handlers (`http.go`) and SQL queries together:

- `identity/`: users, sessions, organizations, invites, API tokens; authenticates every request
- `spaces/`: spaces, members, roles and groups
- `issues/`: issues, transitions, history and issue configuration (types, priorities, statuses)
- `api/`: assembles the routes from every context; end-to-end API tests
- `platform/`: shared infrastructure with no business rules: `db` (migrations, tenant transactions, generated `store`), `httpx` (JSON and error responses), `apperr` (errors), `config`
- `cmd/server`: entry point (`serve`, `migrate`)

## Tenant isolation

The server uses two restricted database roles and refuses to start with one that bypasses row-level security. `app_tenant` handles tenant data and must go through `db.InTenant`. `app_identity` handles identity and is the only role that can read credentials. A migration that adds a table must call `protect_tenant_table`; a test fails if it is forgotten.
