# Syncroom

Agentic-first task manager. See [documentation/development_roadmap.md](documentation/development_roadmap.md) and [documentation/database_schema.md](documentation/database_schema.md).

## Run

Needs Docker, Go 1.21+ (it downloads the pinned toolchain), make and openssl.

```sh
make env    # writes .env with random secrets
make up     # Postgres, migrations, API on http://127.0.0.1:8080, web app on http://127.0.0.1:3000
```

Open the web app, register the first user and create an organization, then set `ALLOW_REGISTRATION=false` in `.env` and run `make up` again.

## Develop

| Command | Does |
|:--|:--|
| `make test` | Integration tests in a throwaway Postgres |
| `make lint` | gofmt and vet |
| `make generate` | Regenerate `backend/infrastructure/postgres/store` from each context's `.sql` queries |
| `make cli` | Build the `tm` command line and MCP server into `backend/bin/tm` |
| `make web` | Web app dev server on http://127.0.0.1:5173 (proxies `/v1` to the API; set `API_URL` to change it) |
| `make web-check` | Check formatting, type-check and build the web app |
| `make web-format` | Format the web app with Prettier |

The Go code lives in `backend/`. It is split into layers, and each layer into the same contexts: identity, spaces, issues, boards, documents and projects; see [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

- `domain/`: types, rules and repository interfaces
  - `identity`: users, sessions, organizations, invites, API tokens
  - `spaces`: spaces, members, roles and groups
  - `issues`: issues, transitions, history, comments, links, attachments and issue configuration (types, statuses, priorities, custom fields)
  - `boards`: boards, filter criteria, columns, sprints, backlog, ranking and search
  - `documents`: documents and their groups
  - `projects`: projects, milestones, initiatives and health updates
- `application/`: use cases
- `infrastructure/`: `postgres` (repositories, migrations, tenant transactions, generated `store`), `files`, `security`, `config`
- `interfaces/http/`: routes and handlers
- `api/`: composition root that wires everything together; end-to-end API tests
- `shared/`: code every layer may use: `apperr` (errors), `patch` (partial updates)
- `cli/`: the `tm` command line, MCP server and agent hook; a client of the HTTP API
- `cmd/server`: entry point (`serve`, `migrate`); `cmd/tm`: the command line

The web app lives in `frontend/` (Vue 3, Vite, Pinia, TanStack Query, Tailwind). It calls the API on the same origin: through the Vite proxy in development and through nginx in Docker. `WEB_PORT` in `.env` sets its port. Like the backend, its code is split into layers and each layer into contexts, with a shared component kit and themes; see [frontend/ARCHITECTURE.md](frontend/ARCHITECTURE.md).

## Tenant isolation

The server uses two restricted database roles and refuses to start with one that bypasses row-level security. `app_tenant` handles tenant data and must go through `db.InTenant`. `app_identity` handles identity and is the only role that can read credentials. A migration that adds a table must call `protect_tenant_table`; a test fails if it is forgotten.

## Agents and the command line

`tm` works without a browser, for people in a terminal and for coding agents. It talks to the API with an API token limited to spaces and issues; your password is never stored.

```sh
make cli && export PATH=$PWD/backend/bin:$PATH
tm init --server http://127.0.0.1:3000 --space PAY   # sign in, save a token
tm task "Build the export" --sub "API" --sub "UI" --start
tm status                      # your open work as a tree
tm transition PAY-1 "In Progress"
tm search refund --type Bug
tm done -m "Shipped behind a flag"
```

`TM_URL`, `TM_ORG`, `TM_TOKEN` and `TM_SPACE` override the saved config, which lives in your user config directory (`TM_CONFIG` to move it).

**MCP server.** `tm mcp` serves the Model Context Protocol on stdio. For Claude Code: `claude mcp add tasks -- tm mcp`.

**Remote MCP.** Hosted agents that can't run `tm` locally use the same server over Streamable HTTP at `POST /v1/orgs/{org}/mcp`, with an API token as the bearer token. The token needs `issues:read`, plus the scopes for whatever the agent should do. `?space=KEY` sets the default space for new tasks.

```sh
claude mcp add --transport http tasks "http://127.0.0.1:3000/v1/orgs/acme/mcp?space=PAY" \
  --header "Authorization: Bearer $TM_TOKEN"
```

It is stateless: each request is checked against its own token, and every tool runs through the regular API routes, so it can do exactly what `tm mcp` with the same token can.

| | |
|:--|:--|
| Tools | `search_issues`, `get_issue`, `create_task` (with `subtasks` for planning), `update_task`, `transition_task`, `start_task`, `add_comment`, `list_board` |
| Resources | `issue://{key}`, `board://{id}` |
| Prompt | `workflow`: a system prompt built from the organization's real spaces, types and statuses (also `tm prompt`) |

Filters are structured criteria, not a query language: the agent turns "my open bugs in PAY" into `{"spaces":["PAY"],"types":["Bug"],"assignees":["me"],"status_categories":["todo","in_progress"]}`. Responses are compact text, paged, with long descriptions cut and a resource link to the rest. `create_task` takes an `idempotency_key` so retries don't duplicate.

**Auto-tracking.** `tm start KEY` makes an issue active. With the hook below, every file the agent edits is logged locally under that issue, and when the agent stops, one comment lists the files touched. At session start the agent is told which task is active.

```json
"hooks": {
  "SessionStart": [{"hooks": [{"type": "command", "command": "tm hook"}]}],
  "PostToolUse": [{"matcher": "Edit|Write|MultiEdit|NotebookEdit", "hooks": [{"type": "command", "command": "tm hook"}]}],
  "Stop": [{"hooks": [{"type": "command", "command": "tm hook"}]}]
}
```
