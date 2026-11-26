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
| `make generate` | Regenerate `backend/platform/db/store` from each context's `.sql` queries |
| `make cli` | Build the `tm` command line and MCP server into `backend/bin/tm` |
| `make web` | Web app dev server on http://127.0.0.1:5173 (proxies `/v1` to the API; set `API_URL` to change it) |
| `make web-check` | Type-check and build the web app |

The Go code lives in `backend/`, organized by bounded context. Each context keeps its service, HTTP handlers (`http.go`) and SQL queries together:

- `identity/`: users, sessions, organizations, invites, API tokens; authenticates every request
- `spaces/`: spaces, members, roles and groups
- `issues/`: issues, transitions, history, comments, links, attachments and issue configuration (types, priorities, statuses)
- `boards/`: boards, filter criteria, columns, sprints, backlog and ranking
- `api/`: assembles the routes from every context; end-to-end API tests
- `platform/`: shared infrastructure with no business rules: `db` (migrations, tenant transactions, generated `store`), `httpx` (JSON and error responses), `apperr` (errors), `config`
- `cli/`: the `tm` command line, MCP server and agent hook; a client of the HTTP API
- `cmd/server`: entry point (`serve`, `migrate`); `cmd/tm`: the command line

The web app lives in `frontend/` (Vue 3, Vite, Pinia, TanStack Query, Tailwind). It calls the API on the same origin: through the Vite proxy in development and through nginx in Docker. `WEB_PORT` in `.env` sets its port.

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
