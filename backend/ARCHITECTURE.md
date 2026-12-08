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
  http/web/            the web app's files, served beside the API
shared/              errors and small types every layer may use (apperr, uuid, patch, live)
cli/                 command line and MCP server (stdio and remote), a client of the HTTP API
  mcp/               the Model Context Protocol itself: JSON-RPC, stdio and HTTP transports; knows nothing of tasks
cmd/                 entry points: server, tm, and demo (seeds demo data through the HTTP API)
```

The contexts are identity, spaces, issues, boards, documents, projects, agents and memory. A context has a package of the same name in each layer, so imports say which layer they mean: `issues "app/domain/issues"` or `issuespg "app/infrastructure/postgres/issues"`. Inside a context's own packages the others are imported as `domain` and `application`.

A request goes `interfaces/http` → `application` → `domain`, and the application reaches the database through ports that `infrastructure` implements.

## Rules

`architecture_test.go` checks these as part of `make test`.

| Code in | May import |
|:--|:--|
| `shared/` | `shared/`, the standard library |
| `domain/` | `shared/`, other domains, the standard library without I/O |
| `application/` | what a domain may, and its own context's application |
| `infrastructure/` | anything but `interfaces/` and `api/` |
| `interfaces/` | anything but `infrastructure/` and `api/` |
| `api/` | everything |

The technical packages (`config`, `files/blob`, the root of `postgres` with `store` and `dbtest`, `httpx` and `web`) import only `shared/` and each other.

Contexts must not depend on each other in a cycle. The order, lowest first: identity, spaces, issues, then boards, documents, projects and agents, then memory.

## Dependencies

The only third-party module is `pgx`, the Postgres driver; writing one is not worth it. Everything else is the standard library or ours: identifiers (`shared/uuid`), access tokens (HMAC-signed JWTs in `infrastructure/security`), password hashes (PBKDF2-HMAC-SHA256, `pbkdf2-sha256$iterations$salt$key`, the cost stored in each hash), the migration runner (`infrastructure/postgres/migrate.go`, which keeps goose's `goose_db_version` history table and its `-- +goose` markers so installs migrated before carry on), the command line (`cli/command.go`, on `flag`) and MCP (`cli/mcp`). Adding a module needs a reason that the standard library cannot meet; ask first.

The MCP server speaks revisions 2024-11-05 to 2025-11-25, which open with `initialize`. The newest revision replaces that with `server/discover`; a client that finds it missing falls back to `initialize`, so nothing is lost until `initialize` is retired.

## Conventions

- Domain types carry JSON tags: they are the published shape of what is read and written, so handlers pass them through without separate transfer objects.
- A use case runs in one transaction through its context's `Store` port, which scopes it to the member's organization and user. Row-level security applies inside it.
- A context that needs another's data inside a transaction asks for a narrow port (such as `spaces.Finder`), which its postgres adapter fills with the owning context's repository. A change that must follow the owner's rules goes through the owner's use cases, as a card move goes through the issues workflow.
- Rules that need no database belong in `domain/`.
- Workflows: a transition's rules (conditions, validators, actions) are a registry in `domain/issues` (`ruleKinds`); a new kind is a new entry. Conditions failing hide a transition and refuse it with `apperr.ForbiddenError` naming who may take it; validators report every problem at once; actions change the item in the same history entry. Saving a workflow or a space's scheme is refused while it would strand work items in statuses it lacks.
- A space's field layout orders, hides and requires fields. Which fields can be required and the check on a new work item are in `domain/issues/layout.go`; `Create` runs it in its transaction, so people and agents meet the same rule, and sub-tasks are exempt.
- A custom field applies to every work item type, or only to those in its `issue_types` (the seeded Story points field: Story). `domain/issues` holds the rule (`Field.AppliesTo`): a value on another type is refused, a required field or a `field_required` validator doesn't ask for it, and the `Values` port leaves out what a field holds on types it doesn't apply to.
- Work items have no built-in dates; projects, initiatives, milestones and sprints do. A team that wants dates on work items adds a custom date field.
- A self-hosted install is set up once. `GET /v1/setup` reports whether it still needs setup, which it does until an organization exists, and whether sign-up is open. `POST /v1/setup` creates the owner, the organization (at the subdomain given, or one derived from the name) and a session in one transaction, behind an advisory lock. With `ALLOW_REGISTRATION` on, the install is open to many organizations instead: it never needs setup, `POST /v1/setup` is refused, and `POST /v1/signup` creates the same three for anyone. A taken subdomain or email is refused with a conflict that names it. People join through an invite link rather than an email. A link lasts `identity.InviteLinkTTL` (24h) and joins as a member; only its hash is stored, and making a new one revokes the last. Logos are checked by their bytes in `domain/identity/logo.go` (PNG, JPEG, WebP or GIF, never SVG), kept in `organization_logos`, and served publicly by their SHA-256.
- Errors callers may see come from `shared/apperr`. Repositories turn database errors into them; use cases decide what a missing row means.
- A person's coding agent acts with that person's token and names itself in the `X-Agent` header. The guard puts it on the `Principal`, `db.InTenantAs` sets it as `app.agent`, and history and comments record it beside the person. The agents context keeps the agent's run on an issue (working, waiting, done and so on).
- Memory is what people and their agents remember: decisions, conventions, lessons. It never holds issue state, which always comes from the issues context. Visibility follows its space and issue through row-level security; queries also hide memory citing an issue or document the reader can't see. Recall also searches documents through the `documents.Finder` port, merging both rankings; documents are never copied into memory. Rules for who may add, promote and forget it, the secret filter and the recall budgets are in `domain/memory`. Agents can't add or promote core memory, so text an agent read can't reach every session. Memory proposed through `POST …/memory/proposals` waits as a candidate: recall, open and the core pack skip them until a member who may change that memory approves them, and whoever may approve one may reject it. A new memory reports active ones in the same place with a similar title as possible conflicts. Search stems English words and matches any word of the question (`app_recall_query`); `api/recall_test.go` holds recall@5 at 0.9 or better. The server runs `memory.Housekeeper` hourly, which expires unapproved candidates and retires an issue's older handoffs.
- Live updates: triggers on issues, comments and agent runs `pg_notify` the `syncroom_changes` channel. `postgres.Listen` feeds a `shared/live.Hub`, and `GET /v1/orgs/{org}/live` streams the changes in visible spaces as server-sent events. They name the issue only; clients refetch through the API.
- The server serves the web app from `WEB_DIR` on the API's origin (`api.WithWeb`): `/v1/` and the health checks go to the API, any other path to `interfaces/http/web`, which falls back to `index.html` for the app's routes. Files are read per request with a content-hash ETag and `Cache-Control: no-cache`; pages carry a Content-Security-Policy that allows the import map by its hash and no other inline script or style.
- SQL lives beside its adapter. After changing it, run `make generate`; the generated `infrastructure/postgres/store` is shared by all adapters.

## Adding a context

Add its package to each layer, add its queries to `sqlc.yaml`, and wire it in `api/api.go`.
