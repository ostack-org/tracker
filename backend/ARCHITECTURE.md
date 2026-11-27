# Backend architecture

```
api/                 composition root: builds adapters, use cases and routes
domain/<context>/    types, rules and the repository interfaces (ports)
application/<context>/ use cases: permissions, transactions, orchestration
infrastructure/      adapters and technical code
  postgres/<context>/  repositories, with their .sql queries
  postgres/            connection, tenant transactions, migrations/, generated store/
  files/               attachments; blob/ stores files on disk
  security/            passwords and tokens
  config/              settings from the environment
interfaces/
  http/<context>/      routes and handlers
  http/httpx/          JSON and error responses
shared/              errors and small types every layer may use
cli/                 command line and MCP server (stdio and remote), a client of the HTTP API
cmd/                 entry points
```

The contexts are identity, spaces, issues, boards, documents and projects. A context has a package of the same name in each layer, so imports say which layer they mean: `issues "app/domain/issues"` or `issuespg "app/infrastructure/postgres/issues"`. Inside a context's own packages the others are imported as `domain` and `application`.

A request goes `interfaces/http` → `application` → `domain`, and the application reaches the database through ports that `infrastructure` implements.

## Rules

`architecture_test.go` checks these as part of `make test`.

| Code in | May import |
|:--|:--|
| `shared/` | `shared/`, the standard library, `uuid` |
| `domain/` | `shared/`, other domains, the standard library without I/O, `uuid` |
| `application/` | what a domain may, and its own context's application |
| `infrastructure/` | anything but `interfaces/` and `api/` |
| `interfaces/` | anything but `infrastructure/` and `api/` |
| `api/` | everything |

The technical packages (`config`, `files/blob`, the root of `postgres` with `store` and `dbtest`, and `httpx`) import only `shared/` and each other.

Contexts must not depend on each other in a cycle. The order, lowest first: identity, spaces, issues, then boards, documents and projects.

## Conventions

- Domain types carry JSON tags: they are the published shape of what is read and written, so handlers pass them through without separate transfer objects.
- A use case runs in one transaction through its context's `Store` port, which scopes it to the member's organization and user. Row-level security applies inside it.
- A context that needs another's data inside a transaction asks for a narrow port (such as `spaces.Finder`), which its postgres adapter fills with the owning context's repository. A change that must follow the owner's rules goes through the owner's use cases, as a card move goes through the issues workflow.
- Rules that need no database belong in `domain/`.
- Errors callers may see come from `shared/apperr`. Repositories turn database errors into them; use cases decide what a missing row means.
- SQL lives beside its adapter. After changing it, run `make generate`; the generated `infrastructure/postgres/store` is shared by all adapters.

## Adding a context

Add its package to each layer, add its queries to `sqlc.yaml`, and wire it in `api/api.go`.
