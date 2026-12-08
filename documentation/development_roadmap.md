# Syncroom Development Roadmap

This plan outlines the development phases required to build a full-featured, agentic-first enterprise task manager. **Syncroom is Agentic-First**: the CLI and MCP server are the primary interfaces, while the Web UI is a secondary "Human Verification Layer."

**Delivery order:** Phases 0-3 form the MVP: foundation, issues, CLI/MCP, then team memory. There is no chat in Syncroom: people talk to their own coding agent (Claude Code and the like), which reaches Syncroom over MCP. Jira import follows the features it must populate, but its ID mapping is in the first migration. CI and tests start in Phase 0; the final phase covers production hardening.

Schema and memory design: [database_schema.md](database_schema.md).

---

## Phase 0: Infrastructure & Auth
**Goal:** Get the core application running.

- [x] **Project Setup**
  - [x] Initialize Go module and directory structure (`backend/`, organized by bounded context).
  - [x] Configure **SQLC** for type-safe PostgreSQL queries.
  - [x] Set up **Docker Compose** (Go backend, Postgres 15+ with pgvector; add Redis only when measurements need it).
  - [x] Create `.env` templates and configuration management.
- [x] **Database Schema**
  - [x] Turn `database_schema.md` into the initial migration, including import references, actors, the event outbox and memory tables.
  - [x] Add Row-Level Security and cross-tenant tests.
  - [x] Implement auto-incrementing **Issue Keys** per space.
- [x] **Authentication**
  - [x] User registration & login (bcrypt).
  - [x] Organization invite flow.
  - [x] JWT access with revocable refresh sessions.
  - [x] Scoped API tokens for CLI, MCP and agents.
- [x] **Self-hosted Setup**
  - [x] A new install opens on a welcome screen with three steps: the admin account, then the organization's name and logo, then an invite link. Setup runs once, under an advisory lock.
  - [x] Invite links instead of email: a link lasts 24 hours, joins as a member, and a new one replaces the old one. Admins make and revoke links in Organization settings → Members.
  - [x] Organization settings → General (name, logo) and Members; the logo shows in the top bar and on the invite page.
  - [x] `make reset` deletes all data and starts a fresh install.
  - [x] Open sign-up (`ALLOW_REGISTRATION=true`): no one-time setup; anyone takes the same three steps at `/start` ("Get started") for an account and an organization of their own, at an editable address. Many organizations per install.

---

## Phase 1: Core Issue Model
**Goal:** Basic task management (Create, Read, Update, Delete).

- [x] **Spaces**
  - [x] Create, update, archive and list spaces (key, name, lead, description).
  - [x] Access levels: open, limited, private. Private spaces show outsiders only their name, key and lead.
  - [x] Add and remove space members (users, groups) with roles; only space admins and org admins change access.
  - [x] Change a space's key, keeping old issue keys working.
- [x] **Issue Types & Priorities**
  - [x] Global and Space-specific configuration for Types (Task, Bug, Epic, Initiative, Story) and Priorities.
- [x] **Minimum access and workflow**
  - [x] Enforce space and issue-security permissions from the first endpoint.
  - [x] Enforce comment visibility (role or group restricted).
  - [x] Seed default types, statuses, priorities, resolutions and a simple workflow.
- [x] **Issue CRUD**
  - [x] Create issue endpoints (with Epic/Sub-task hierarchy).
  - [x] Get single issue (expand parent/children).
  - [x] Update issue details (title, description, assignee, labels).
  - [x] Transitions along the workflow; done statuses set a resolution.
  - [x] List a space's issues with simple filters and cursor pages.
  - [x] Add optimistic locking, idempotency, history and outbox writes.
  - [x] Move issues between spaces (with sub-tasks), keeping old keys working.
- [x] **Relationships**
  - [x] Issue Linking (blocks, duplicates, relates to).
  - [x] Remote Links (stored by URL; GitHub/Bitbucket sync comes with integrations).
- [x] **Social Features**
  - [x] Comments (Markdown stored; rendered by the web app).
  - [x] Watching.
  - [x] Attachments (local filesystem, content-addressed; S3 later).

---

## Phase 2: Agentic Core (MVP)
**Goal:** Make Syncroom fully functional via Claude Code / OpenCode without a browser.

- [x] **MCP Server (The Bridge)**
  - [x] Implement the Model Context Protocol (`tm mcp`, stdio, official Go SDK).
  - [x] **Tools:** `search_issues`, `get_issue`, `create_task`, `update_task`, `transition_task`, `add_comment`, `list_board`, plus `start_task`.
  - [x] Paginate and token-limit every tool response; return references for large content.
  - [x] **Resources:** `board://{id}`, `issue://{key}`.
  - [x] **Prompt Templates:** `workflow` builds the agent's system prompt from the organization's spaces, types and statuses.
  - [x] Remote MCP over HTTP for hosted agents (`POST /v1/orgs/{org}/mcp`, stateless Streamable HTTP, API token as bearer).
  - [x] **Agent presence:** `start_task` and `set_status` show the agent's run on the issue's board card and in its details (working, waiting, blocked, done...), idle after 5 minutes without a tool call. History and comments show the agent with its logo.
  - [x] **Live updates:** Postgres LISTEN/NOTIFY feeds a server-sent event stream (`GET /v1/orgs/{org}/live`); open pages refresh as agents and people change issues.
- [x] **Headless CLI (`tm`)**
  - [x] Build a Go binary using `cobra`.
  - [x] `tm init` (sign in, pick the organization, save a scoped API token).
  - [x] `tm task "Build X"` (creates a ticket and prints the key, e.g. `PAY-1`).
  - [x] `tm status` (prints a tree of active tasks).
  - [x] `tm transition PAY-1 "In Progress"`; also `start`, `done`, `show`, `comment`, `search`, `prompt`.
- [x] **The "Vibe Coding" Loop**
  - [x] **Agent Auto-Planning:** `create_task` takes `subtasks`, so an agent plans the work as sub-tasks in one call.
  - [x] **Auto-Tracking:** `tm hook` logs files the agent edits under the active issue and comments them when the agent stops. (Rule-based; no LLM needed.)

---

## Phase 3: Team Memory
**Goal:** Coding agents working through MCP recall the team's decisions and lessons across sessions and people, with a small, bounded prompt. Current status always comes from the live PM tools, never from memory.

- [x] **Memory tools (MCP)**
  - [x] `memory_search`, `memory_get`, `remember`, `forget`.
  - [x] Recall documents: `memory_search` covers space documents, `read_document` reads them in parts, and memories cite them.
  - [x] Cite memory sources (issue keys, documents, comments, runs).
  - [x] Show, edit and delete what Syncroom remembers in the web app.
- [x] **Context builder**
  - [x] The `workflow` prompt carries core memory (1,200-token cap) and the active issue.
  - [x] Search returns at most 5 snippets / 800 tokens; open selected entries only.
  - [x] Expose context token counts for debugging (`tm prompt --tokens`).
- [ ] **Retrieval, in order**
  - [x] 1. Full-text + trigram search with permission filtering before ranking.
  - [ ] 2. Optional embeddings, reciprocal rank fusion, recency and deduplication. Fusion (memory with documents), recency and deduplication are built, and search stems words; embeddings wait until keyword recall falls short of the target.
  - [ ] 3. Approximate vector index only if measured latency requires it.
- [x] **Write lifecycle**
  - [x] Capture explicit memories and end-of-run lessons. Proposed lessons wait as candidates and may cite runs and comments.
  - [x] Reject secrets and transient PM state; handle duplicates and contradictions. A new memory reports active ones it may contradict.
  - [x] Consolidate in the background; require approval to promote untrusted sources. Candidates wait for a member's approval; consolidation expires old ones and retires older handoffs.

**Done when:**
- [x] A new session recalls a decision from an old one, with its source.
- [x] Growing archived memory 100x does not grow the starting prompt.
- [x] A user never receives memory from an inaccessible space or issue.
- [x] Injected instructions in a comment cannot authorize actions or become core memory.
- [x] A fixed question set meets an agreed recall target before embeddings are kept. `api/recall_test.go`: recall@5 is 1.00 against a target of 0.9.

---

## Phase 4: Background Daemon & Automation (dropped)
Syncroom doesn't start coding agents. People run Claude Code themselves; it tracks its work through the `tasks` MCP server, reports its status and keeps memory. A queue and `tm daemon` were built and then removed.

---

## Phase 5: Agile Management
**Goal:** Boards for every space, in the style each team works in.

- [x] **Board Configuration**
  - [x] Structured filter criteria and an evaluator for boards; each filter keeps the natural-language request it came from. (Agents turning a request into criteria ships with Phase 2.)
  - [x] Board types: Kanban, Scrum, List, Calendar and Timeline; several boards per space. (Calendar and Timeline render as lists until their views exist.)
  - [x] Filter-backed, multi-space boards with many statuses per column and WIP limits.
- [x] **Sprints**
  - [x] Create, start, update and delete sprints; one active sprint per board.
  - [x] Add/Remove issues from sprints.
  - [x] Complete sprint: done issues stay recorded, the rest go to the backlog or another sprint.
- [x] **Ranking**
  - [x] Reorder issues within a column (`rank` midpoint sorting with rebalancing).
  - [x] Drag-and-drop frontend logic: a drop into another column runs the workflow transition, then ranks.
- [x] **Backlog View**
  - [x] View all issues not in an active sprint.
  - [x] Move issues to a sprint (up to 100 per call).

---

## Phase 6: Workflow Engine
**Goal:** Allow teams to define their own process lifecycles.

- [x] **Workflows**
  - [x] Define workflows (steps, transitions): org admins edit the organization's, space admins their space's. Settings → Workflows.
  - [x] Map statuses (To Do, In Progress, Done) to workflow steps. New statuses join the default workflow; removing a status work items are in is refused.
  - [x] Pick a workflow per work type in each space (workflow scheme); a switch that would strand items is refused.
  - [x] Choose the organization's default workflow.
  - [x] Visual editor: a full-screen diagram (Vue Flow) where statuses are boxes, transitions are lines drawn by dragging between them, and a side panel edits the selection and its rules. Where each status sits is saved in `workflow_steps.layout`; a save without a layout keeps it.
- [x] **Transitions**
  - [x] Execute transitions (move issue from A to B), with a comment carried in the same request (`tm transition -m`, `transition_task`).
  - [x] Validate transition permissions: edit access, then the transition's conditions. Transitions you can't take are hidden.
- [x] **Conditions & Validators**
  - [x] Conditions: only the assignee, only the reporter, only space admins, only people (not coding agents); all or any of them. Unknown rules fail closed.
  - [x] Validators: a field is filled in (built-in or custom), sub-tasks are done, a comment is given. Every failure is reported at once.
- [x] **Post-Functions**
  - [x] Actions on transition: assign to whoever moves it, clear the assignee, add a label. Resolution and resolved date follow the done category; changes land in the same history entry.
  - [ ] Further actions (set a field, update rank) when a team needs them: each is one entry in `domain/issues` `ruleKinds`.

---

## Phase 7: Access & Customization
**Goal:** Simple governance in the style of Linear, not Jira: fixed roles with rights set in code, settings on the space itself, and no schemes to map. (Jira's permission, notification, screen and field configuration schemes were dropped in migration 00020.)

- [x] **Space Roles**
  - [x] Fixed roles: Admin manages settings, access and members; Member creates and edits work; Viewer views and comments. Org owners and admins manage every space.
  - [x] One role per user or group in a space, changed in place (`PATCH …/spaces/{key}/members/{id}`).
  - [x] Space settings → General (name, key, description, access, lead, archive) and Members (add people or groups, change roles, remove).
  - [x] Join open spaces (as a Member) and limited ones (as a Viewer) yourself, and leave any space; the sidebar lists the spaces you belong to.
- [x] **Fields**
  - [x] Custom fields: global and space-specific (text, number, date, checkbox, select, multi-select, user, URL, with options). Work-item dates are custom date fields.
  - [x] Store values in typed columns (controlled EAV; index measured query patterns).
  - [x] One layout per space (from the organization's template) orders and hides a work item's fields, in the create form and the details alike.
  - [x] Mark labels or a custom field required in the layout; creating a work item without it is refused for people and agents alike, naming every missing field. Sub-tasks are exempt.
- [ ] **Notifications**
  - [ ] An inbox per person: assigned to you, mentioned, and changes to work items you watch.
  - [ ] Each person picks which of those reach them; no organization-wide rules.

---

## Phase 8: Advanced Features
**Goal:** Enterprise-grade capabilities.

- [ ] **Time Tracking**
  - [ ] Worklogs (start timer, manual entry).
  - [ ] Time estimates vs. actuals.
- [ ] **Issue Security**
  - [ ] Administration for security levels; enforcement ships in Phase 1.
- [ ] **Labels & Versions**
  - [ ] Manage Labels and Space Versions.
  - [ ] Link issues to FixVersion/AffectsVersion.
- [ ] **Audit Log**
  - [ ] Expose the grouped change history recorded since Phase 1.
  - [ ] View history per issue.

---

## Phase 9: Jira Import
**Goal:** Repeatable, resumable migration from Jira Cloud or Data Center.

- [ ] **Connector**
  - [ ] Cloud API first or Data Center first, depending on the source instance.
  - [ ] Immutable external IDs, checkpoints, rate-limit handling and delta sync.
  - [ ] Dry run with mapping preview and problem report.
- [ ] **Import in order**
  - [ ] Users/groups (with placeholders) and permissions/security.
  - [ ] Spaces (still called projects in Jira's API and in Data Center), types, statuses, fields, workflows and schemes.
  - [ ] Issues, then parents and links; aliases for former keys.
  - [ ] Comments, worklogs, attachments and grouped history.
  - [ ] Filters (JQL translated to criteria; untranslatable ones reported), boards, sprints and rank.
- [ ] **Fidelity**
  - [ ] Preserve raw ADF/wiki markup and unknown fields; archive unmapped records.
  - [ ] Import automation disabled and unsupported conditions/validators fail-closed.
  - [ ] Suppress notifications, webhooks and automation during import.
- [ ] **Verify**
  - [ ] Re-run without duplicates; reconcile counts and attachment checksums.
  - [ ] Compare access for sample users before cutover.
  - [ ] Index imported text as untrusted.

---

## Phase 10: Search & Dashboards
**Goal:** Advanced query and visualization.

- [ ] **Search Engine**
  - [ ] Extend the Phase 3 search index to the full UI and reporting.
  - [ ] Natural-language search: the agent turns a request into criteria, shows its interpretation, and can save it as a filter.
  - [ ] Visual criteria editor in the UI for adjusting a saved filter (Status, Assignee, Labels).
- [ ] **Dashboards**
  - [ ] Create user-specific and global dashboards.
  - [ ] **Gadgets** (Widget system):
    - [ ] "My Issues" (Pie chart).
    - [ ] "Created vs. Resolved" (Trend).
    - [ ] "Issues by Status".
    - [ ] "Recent Issues" list.
  - [ ] Configure gadget parameters (queries, columns).

---

## Phase 11: Integrations & Automation
**Goal:** Connect to external tools.

- [ ] **Webhooks**
  - [ ] Create/Manage webhooks per space.
  - [ ] Event dispatching (Issue Created, Transitioned, etc.).
- [ ] **Automation Rules**
  - [ ] Create triggers and actions (JSON-based rules).
  - [ ] Run rules asynchronously (background worker).
- [ ] **External Integrations**
  - [ ] GitHub/Bitbucket push triggers.
  - [ ] Slack/Discord notifications.

---

## Phase 12: Frontend (Pure SPA Dashboard)
**Goal:** A highly responsive single-page application with no third-party code: no npm packages, no build step.

- [x] **Tech Stack** (replacing Vue 3, Vite, Pinia, Vue Router, TanStack Query, tiptap, vue-flow and Tailwind, which brought in 164 runtime packages)
  - [x] Web components in the light DOM, our own signals and `html` tagged-template renderer.
  - [x] Plain JavaScript with JSDoc and `// @ts-check`; native ES modules with an import map; no bundler.
  - [x] Hand-written CSS on our own tokens and themes; self-hosted fonts; Lucide icon paths copied in.
  - [x] Our own router (History API) and query cache.
  - [x] Markdown `<textarea>` with a preview and our own safe renderer, replacing the tiptap editor.
  - [x] Served by the Go server from `WEB_DIR` on the API's origin; nginx and the `web` container go.
  - [x] Formatting in editors (`.prettierrc.json`, `.editorconfig`); checks with Node built-ins only (`check-architecture.mjs`, `node --test`).
- [x] **Zero-dependency web app** (in `web/`; the Vue app is gone)
  - [x] Foundation: signals, renderer, component base, router, query cache, HTTP client, Go static handler, tests.
  - [x] Design system: tokens, themes, fonts, icons, the ostack `ui` kit (its own repository, vendored with the `core` framework), the Markdown editor, and a `/kit` page showing it.
  - [x] App shell and identity: router and guards, shell and navigation, setup, sign-in, invites, account and organization settings.
  - [x] Spaces and issues, including the SVG workflow editor, global search, the work item dialog and live updates.
  - [x] Boards, projects, documents, agents and memory.
  - [x] Cutover: `frontend/`, nginx and the `web` container deleted; Makefile, README, CLAUDE.md and architecture files updated. Interactions that screenshots cannot show (drag and drop, saving dialogs, the dark theme) still want a manual pass in a browser.
- [ ] **Accessibility (WCAG 2.2 AA, public-sector use)**: see [accessibility.md](accessibility.md)
  - [x] Theme contrast test, static a11y checks in `make web-check`, keyboard links on work item rows.
  - [x] Kit widgets (tabs, menus, fields), app frame (skip link, page titles, focus on navigation), drag-and-drop alternatives, colour-only meaning, target size, forced colours.
  - [ ] Human screen-reader and keyboard test pass, reflow check at 320px, then the ACR.
- [ ] **Implementation**
  - [x] Create a "pure SPA" routing structure (no server-side re-renders).
  - [x] Implement real-time state syncing (EventSource on the server's live stream).
- [ ] **Views**
  - [x] Memory browser: view source, edit, approve, forget.
  - [x] Issue Detail Page (a drawer, linkable with `?issue=KEY`).
  - [ ] Board views: Kanban and Scrum with backlog (done, native drag and drop), List (basic), Calendar and Timeline.
  - [ ] List/Table View (Data Table with filtering).
  - [ ] Space Settings / Administration.
- [ ] **State Management**
  - [x] A query cache for API data (TanStack Query today; our own in `web/`).

---

## Phase 13: Other Importers
**Goal:** Import from existing trackers (Linear, GitHub Issues, Trello).

- [ ] **Migration Service**
  - [ ] Reuse the Jira import framework and `syncroom import` CLI.
  - [ ] Authenticate with source (GitHub/Linear/CSV).
  - [ ] Migrate projects, repositories and boards -> Spaces.
  - [ ] Migrate Issues -> Issues (with ID mapping).
  - [ ] Migrate Comments & Attachments.
  - [ ] Handle "Status Mapping" (Source "Todo" -> Target "To Do").

---

## Phase 14: Deployment & CI/CD
**Goal:** Make it production-ready.

- [ ] **CI/CD**
  - [ ] GitHub Actions (Lint, Test, Build, Deploy).
  - [ ] Automated Docker image builds.
- [ ] **Testing**
  - [ ] Unit tests (Go).
  - [ ] Integration tests (Database transactions).
  - [ ] E2E tests (Playwright for frontend).
  - [ ] Permission, prompt-injection, memory-recall and cost evaluations.
- [ ] **Production Config**
  - [ ] Encrypted backups and tested restore.
  - [ ] Reverse proxy (Nginx/Traefik).
  - [ ] SSL termination.
  - [ ] Log aggregation (Loki/ELK).
