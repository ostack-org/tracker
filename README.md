<img width="1247" height="716" alt="Screenshot 2026-12-04 at 1 51 01 PM" src="https://github.com/user-attachments/assets/afe96948-4049-4919-9c7d-4cb6c97eafed" />

___
# ostack tracker

Agentic-first task manager. See [documentation/development_roadmap.md](documentation/development_roadmap.md) and [documentation/database_schema.md](documentation/database_schema.md).

## Run

Needs Docker, Go 1.21+ (it downloads the pinned toolchain), make and openssl.

```sh
make env    # writes .env with random secrets
make up     # Postgres, migrations, the API and the web app, both on http://127.0.0.1:8080
```

Open the web app. A new install opens on its welcome screen, which takes three steps:

1. Create the admin account.
2. Name the organization and optionally upload its logo.
3. Make an invite link and share it with your team.

Whoever reaches the welcome screen first claims the install, so finish setup before you expose it beyond localhost. Nobody needs email to join: an invite link lets anyone who opens it within 24 hours sign up as a member, and making a new link ends the old one. Admins make links under Organization settings → Members, where they can also revoke them.

`ALLOW_REGISTRATION` picks between the two ways to run it:

- `false` (a self-hosted install for one organization): the welcome screen above runs once, and people join only through an invite.
- `true` (a hosted service for many organizations): there is no one-time setup. The front page is **Get started**, the same three steps at `/start`, and anyone can take them to get an account and an organization of their own, at an address they pick. Signed-in people can make more organizations from the organization chooser. There is no email check, so only the sign-in rate limit stands in the way of throwaway accounts.

`make up` keeps the database and uploaded files between runs and applies new migrations. To start over from the welcome screen, run `make reset`: it asks for confirmation, deletes the containers and their volumes (all data), and starts a fresh install.

## Deploy

A push to `main` that passes CI deploys to app.ostack.ca (the `deploy` job in `.github/workflows/ci.yml`, in the `production` environment, which only `main` can use). The job sends the commit as a tar over SSH with a key that can only run `deploy/server/deploy.sh`, installed on the server as `/usr/local/bin/tracker-deploy`. The script unpacks the commit beside the live copy in `/opt/syncroom`, keeps the server's `.env`, `Caddyfile` and `compose.prod.yml`, swaps it in, rebuilds, waits for `/readyz`, and puts the previous version back if the new one doesn't build or come up. The deployed commit is in `/opt/syncroom/REVISION`.

After changing `deploy/server/deploy.sh`, copy it to the server yourself: deploys run the installed copy, not the one in the commit.

## Develop

| Command | Does |
|:--|:--|
| `make reset` | Delete all data and start a fresh install (asks first) |
| `make demo` | Start everything and fill a fresh install with a demo organization: people, spaces, sprints, projects, initiatives, documents, memory and agents at work. Sign in as `maya@example.com` with `syncroom-demo-2026`. On an install already set up, run `make reset` first |
| `make test` | Integration tests in a throwaway Postgres |
| `make lint` | gofmt and vet |
| `make generate` | Regenerate `backend/infrastructure/postgres/store` from each context's `.sql` queries |
| `make cli` | Build the `tm` command line and MCP server into `backend/bin/tm` |
| `make web` | Serve `web/` from your working tree on http://127.0.0.1:8080: edit, reload, no build |
| `make web-check` | Architecture and whitespace checks and unit tests for the web app, and its types if `tsc` is installed |

The Go code lives in `backend/`. It is split into layers, and each layer into the same contexts: identity, spaces, issues, boards, documents, projects and agents; see [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md).

- `domain/`: types, rules and repository interfaces
  - `identity`: users, sessions, organizations and their logos, first-run setup, invites and invite links, API tokens
  - `spaces`: spaces, members, roles and groups
  - `issues`: issues, transitions, history, comments, links, attachments and issue configuration (types, statuses, priorities, custom fields, workflows)
  - `boards`: boards, filter criteria, columns, sprints, backlog, ranking and search
  - `documents`: documents and their groups
  - `projects`: projects, milestones, initiatives and health updates
- `application/`: use cases
- `infrastructure/`: `postgres` (repositories, migrations, tenant transactions, generated `store`), `files`, `security`, `config`
- `interfaces/http/`: routes and handlers
- `api/`: composition root that wires everything together; end-to-end API tests
- `shared/`: code every layer may use: `apperr` (errors), `patch` (partial updates)
- `cli/`: the `tm` command line, MCP server and agent hook; a client of the HTTP API
- `cmd/server`: entry point (`serve`, `migrate`); `cmd/tm`: the command line; `cmd/demo`: the demo seeder behind `make demo`

The web app lives in `web/`: web components, plain JavaScript with JSDoc types and hand-written CSS, with no npm packages and no build step. The Go server serves it from `WEB_DIR` on the API's origin (the Docker image carries it). Like the backend, its code is split into layers and each layer into contexts, with a shared component kit and themes; see [web/ARCHITECTURE.md](web/ARCHITECTURE.md). Node is needed only to run its checks.

## Dependencies

The backend has one third-party module, the Postgres driver `pgx`; the web app has none. Tokens, password hashing, migrations, the command line and the MCP server are written on the standard library; see [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md#dependencies).

Passwords are hashed with PBKDF2. An install created before that change holds bcrypt hashes, which cannot be checked any more: run `make reset` on a development install, or have its people sign up again.

## Tenant isolation

The server uses two restricted database roles and refuses to start with one that bypasses row-level security. `app_tenant` handles tenant data and must go through `db.InTenant`. `app_identity` handles identity and is the only role that can read credentials. A migration that adds a table must call `protect_tenant_table`; a test fails if it is forgotten.

## Agents and the command line

`tm` works without a browser, for people in a terminal and for coding agents. It talks to the API with an API token limited to spaces and issues; your password is never stored.

```sh
make cli && export PATH=$PWD/backend/bin:$PATH
tm init --server http://127.0.0.1:8080 --space PAY   # sign in, save a token
tm task "Build the export" --sub "API" --sub "UI" --start
tm status                      # your open work as a tree
tm transition PAY-1 "In Progress"
tm transition PAY-1 Done -m "Shipped behind the flag"   # some transitions require a comment
tm search refund --type Bug
tm done -m "Shipped behind a flag"
```

`TM_URL`, `TM_ORG`, `TM_TOKEN` and `TM_SPACE` override the saved config, which lives in your user config directory (`TM_CONFIG` to move it).

**MCP server.** `tm mcp` serves the Model Context Protocol on stdio. For Claude Code: `claude mcp add tasks -- tm mcp`.

**Remote MCP.** Hosted agents that can't run `tm` locally use the same server over Streamable HTTP at `POST /v1/orgs/{org}/mcp`, with an API token as the bearer token. The token needs `issues:read`, plus the scopes for whatever the agent should do. `?space=KEY` sets the default space for new tasks.

```sh
claude mcp add --transport http tasks "http://127.0.0.1:8080/v1/orgs/acme/mcp?space=PAY" \
  --header "Authorization: Bearer $TM_TOKEN"
```

It is stateless: each request is checked against its own token, and every tool runs through the regular API routes, so it can do exactly what `tm mcp` with the same token can.

| | |
|:--|:--|
| Tools | `search_issues`, `get_issue`, `create_task` (with `subtasks` for planning), `update_task`, `transition_task`, `start_task`, `set_status`, `add_comment`, `list_board`, `memory_search`, `memory_get`, `read_document`, `remember`, `forget` |
| Resources | `issue://{key}`, `board://{id}` |
| Prompt | `workflow`: a system prompt built from the organization's real spaces, types and statuses, with core memory (also `tm prompt`; `--tokens` prints its size) |

Filters are structured criteria, not a query language: the agent turns "my open bugs in PAY" into `{"spaces":["PAY"],"types":["Bug"],"assignees":["me"],"status_categories":["todo","in_progress"]}`. Responses are compact text, paged, with long descriptions cut and a resource link to the rest. `create_task` takes an `idempotency_key` so retries don't duplicate.

**Agent status.** `start_task` shows the agent on the issue as working. `set_status` reports `working`, `waiting` (on you), `blocked`, `done`, `failed` or `stopped`, with a short note; moving the issue to a done status reports done. Every tool call counts as a sign of life, and after 5 minutes without one the run shows as idle. The status shows on the issue's board card and in its details. The agent's comments and changes are listed under "Claude Code" with its logo in the issue's Agent activity tab, and open pages update live.

**Team memory.** Agents keep decisions, conventions and lessons with `remember`, citing the issues they came from, and a later session (or a teammate's agent) recalls them with `memory_search` and `memory_get`. Search also covers the documents kept in spaces, which agents read a part at a time with `read_document` and can cite in `remember` as `doc:<id>`. Search is full text plus trigrams, returns at most 5 short hits within 800 tokens, and only shows memory and documents from spaces and issues the reader can see; memory kept for "only me" stays private. Text that looks like a secret is refused, an exact repeat returns the existing memory, and `supersedes` replaces an outdated one. Core memory (at most 1,200 tokens) starts every session through the workflow prompt and the SessionStart hook; only people can make memory core, on the Memory page, where memory is also edited and forgotten. Tokens need `memory:read` and `memory:write`; `tm init` asks for them, and older tokens without them still work for tasks. Search stems words and matches questions in people's own words. Proposed lessons (`POST /v1/orgs/{org}/memory/proposals`) wait under "To review" on the Memory page until a member approves or rejects them; unapproved ones expire, and an issue's older handoffs are retired automatically.

**Auto-tracking.** `tm start KEY` makes an issue active. With the hook below, every file the agent edits is logged locally under that issue, and when the agent stops, one comment lists the files touched. At session start the agent gets the team's core memory and is told which task is active.

```json
"hooks": {
  "SessionStart": [{"hooks": [{"type": "command", "command": "tm hook"}]}],
  "PostToolUse": [{"matcher": "Edit|Write|MultiEdit|NotebookEdit", "hooks": [{"type": "command", "command": "tm hook"}]}],
  "Stop": [{"hooks": [{"type": "command", "command": "tm hook"}]}]
}
```
