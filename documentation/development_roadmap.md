# Syncroom Development Roadmap

This plan outlines the development phases required to build a full-featured, agentic-first enterprise task manager. **Syncroom is Agentic-First**: the CLI and MCP server are the primary interfaces, while the Web UI is a secondary "Human Verification Layer."

**Delivery order:** Phases 0-3 form the MVP: foundation, issues, CLI/MCP, then memory and chat. The daemon follows once agent actions are bounded and audited. Jira import follows the features it must populate, but its ID mapping is in the first migration. CI and tests start in Phase 0; the final phase covers production hardening.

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

---

## Phase 1: Core Issue Model
**Goal:** Basic task management (Create, Read, Update, Delete).

- [x] **Spaces**
  - [x] Create, update, archive and list spaces (key, name, lead, description).
  - [x] Access levels: open, limited, private. Private spaces show outsiders only their name, key and lead.
  - [x] Add and remove space members (users, groups) with roles; only space admins and org admins change access.
  - [ ] Change a space's key, keeping old issue keys working (needs issues first).
- [x] **Issue Types & Priorities**
  - [x] Global and Space-specific configuration for Types (Task, Bug, Epic, Initiative, Story) and Priorities.
- [ ] **Minimum access and workflow**
  - [x] Enforce space and issue-security permissions from the first endpoint.
  - [ ] Enforce comment visibility (ships with comments).
  - [x] Seed default types, statuses, priorities, resolutions and a simple workflow.
- [ ] **Issue CRUD**
  - [x] Create issue endpoints (with Epic/Sub-task hierarchy).
  - [x] Get single issue (expand parent/children).
  - [x] Update issue details (title, description, assignee, labels).
  - [x] Transitions along the workflow; done statuses set a resolution.
  - [x] List a space's issues with simple filters and cursor pages.
  - [x] Add optimistic locking, idempotency, history and outbox writes.
  - [ ] Preserve old keys when issues move (lookups already follow aliases; moving issues is not built yet).
- [ ] **Relationships**
  - [ ] Issue Linking (blocks, duplicates, relates to).
  - [ ] Remote Links (GitHub/Bitbucket integration).
- [ ] **Social Features**
  - [ ] Comments (Markdown support).
  - [ ] Voting and Watching.
  - [ ] Attachments (S3 or local filesystem).

---

## Phase 2: Agentic Core (MVP)
**Goal:** Make Syncroom fully functional via Claude Code / OpenCode without a browser.

- [ ] **MCP Server (The Bridge)**
  - [ ] Implement the Model Context Protocol (MCP).
  - [ ] **Tools:** `search_issues`, `get_issue`, `create_task`, `update_task`, `transition_task`, `add_comment`, `list_board`.
  - [ ] Paginate and token-limit every tool response; return references for large content.
  - [ ] **Resources:** `syncroom://board/{board_id}`, `syncroom://task/{id}`.
  - [ ] **Prompt Templates:** Auto-generate the `system_prompt` for agents using Syncroom's workflow.
- [ ] **Headless CLI (`syncroom`)**
  - [ ] Build a Go binary using `cobra`.
  - [ ] `syncroom init` (Auth & Organization setup).
  - [ ] `syncroom task "Build X"` (Creates a ticket and returns the key, e.g., `PROJ-1`).
  - [ ] `syncroom status` (Prints a CLI tree of active tasks).
  - [ ] `syncroom transition PROJ-1 "In Progress"`.
- [ ] **The "Vibe Coding" Loop**
  - [ ] **Agent Auto-Planning:** When an agent creates an issue, it should be able to generate child-subtasks automatically.
  - [ ] **Auto-Tracking:** An LLM hook that detects "I am editing file X" and updates the active issue in the background.

---

## Phase 3: Memory & Chat
**Goal:** Chat with the PM tool, with useful recall across sessions and a small, bounded prompt.

- [ ] **Chat**
  - [ ] `syncroom chat`: ask about spaces, plan work, and create or update issues in natural language.
  - [ ] Provider adapter and tool loop shared by CLI, web and later Slack/Discord.
  - [ ] Read current status through live PM tools, never from memory.
  - [ ] Cite issue keys and memory sources; confirm bulk, destructive or external actions.
  - [ ] Save transcripts; compact old turns into a rolling summary.
- [ ] **Memory tools**
  - [ ] `memory_search`, `memory_get`, `remember`, `forget`, `session_search`.
  - [ ] Show, edit and delete what Syncroom remembers.
- [ ] **Context builder**
  - [ ] Start with core memory (1,200-token cap), active issue and recent turns.
  - [ ] Search returns at most 5 snippets / 800 tokens; open selected entries only.
  - [ ] Expose context token counts for debugging.
- [ ] **Retrieval, in order**
  - [ ] 1. Full-text + trigram search with permission filtering before ranking.
  - [ ] 2. Optional embeddings, reciprocal rank fusion, recency and deduplication.
  - [ ] 3. Approximate vector index only if measured latency requires it.
- [ ] **Write lifecycle**
  - [ ] Capture explicit memories and end-of-run lessons; flush before compaction.
  - [ ] Reject secrets and transient PM state; handle duplicates and contradictions.
  - [ ] Consolidate in the background; require approval to promote untrusted sources.

**Done when:**
- [ ] A new session recalls a decision from an old one, with its source.
- [ ] Growing archived memory 100x does not grow the starting prompt.
- [ ] A user never receives memory from an inaccessible space, issue or chat.
- [ ] Injected instructions in a comment cannot authorize actions or become core memory.
- [ ] A fixed question set meets an agreed recall target before embeddings are kept.

---

## Phase 4: Background Daemon & Automation
**Goal:** Syncroom takes over and runs the coding for you.

- [ ] **Headless Scheduler**
  - [ ] `syncroom-daemon`: A background Go service that claims `agent_runs.state = pending` using leases, retries and idempotency keys.
  - [ ] **Execution:** When a task is pending, start an isolated headless agent session (e.g. `claude -p "Complete task: MOB-1"`) with limited tools, time and cost.
  - [ ] **Feedback:** Add a concise result comment and save a handoff memory when it finishes.
  - [ ] Load the issue pack and core memory; retrieve older context on demand.
- [ ] **Git Integration**
  - [ ] Auto-create feature branches (e.g., `feat/MOB-1-auth`).
  - [ ] Auto-commit and push to the feature branch when enabled for the space; never push directly to the default branch.

---

## Phase 5: Agile Management
**Goal:** Boards for every space, in the style each team works in.

- [ ] **Board Configuration**
  - [ ] Structured filter criteria and an evaluator for boards; filters are created from natural language.
  - [ ] Board types: Kanban, Scrum, List, Calendar and Timeline; several boards per space.
  - [ ] Filter-backed, multi-space boards with many statuses per column and WIP limits.
- [ ] **Sprints**
  - [ ] Create/Archive sprints.
  - [ ] Add/Remove issues from sprints.
  - [ ] Complete sprint (mark issues as finished).
- [ ] **Ranking**
  - [ ] Reorder issues within a column (`rank` midpoint sorting with rebalancing).
  - [ ] Drag-and-drop frontend logic (syncing sequence on drop).
- [ ] **Backlog View**
  - [ ] View all issues not in an active sprint.
  - [ ] Bulk move to sprint.

---

## Phase 6: Workflow Engine
**Goal:** Allow teams to define their own process lifecycles.

- [ ] **Workflows**
  - [ ] Define workflows (steps, transitions).
  - [ ] Map statuses (To Do, In Progress, Done) to workflow steps.
- [ ] **Transitions**
  - [ ] Execute transitions (move issue from A to B).
  - [ ] Validate transition permissions.
- [ ] **Conditions & Validators**
  - [ ] Check conditions (e.g., "Only Assignee can Resolve").
  - [ ] Enforce validators (e.g., "Fix Version is mandatory").
- [ ] **Post-Functions**
  - [ ] Automations on transition (e.g., "Set Resolution Date", "Update Rank").

---

## Phase 7: Schemes & Customization
**Goal:** Flexible governance for teams and organizations.

- [ ] **Space Roles**
  - [ ] Define roles per space (Developers, Managers).
  - [ ] Assign users/groups to roles.
- [ ] **Field Configurations**
  - [ ] Define screens (Create/Edit/View).
  - [ ] Map fields to screens (Make mandatory/optional).
- [ ] **Custom Fields**
  - [ ] Global and Space-specific custom fields (all types in the schema, with contexts and options).
  - [ ] Store values in typed columns (controlled EAV; index measured query patterns).
- [ ] **Schemes**
  - [ ] Permission Schemes (Map roles to permissions).
  - [ ] Notification Schemes (Map events to recipients).
  - [ ] Field Config Schemes (Map spaces to field layouts).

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
**Goal:** A highly responsive, single-page application experience using Vue.js.

- [ ] **Tech Stack**
  - [ ] **Vue 3** (Composition API).
  - [ ] **Vite** (Fast build tool/SPA feel).
  - [ ] **Pinia** (Reactive state management).
  - [ ] **Vue Router** (Client-side navigation).
  - [ ] **Tailwind CSS** (Utility-first styling).
- [ ] **Implementation**
  - [ ] Create a "pure SPA" routing structure (no server-side re-renders).
  - [ ] Implement real-time state syncing (WebSocket/EventSource).
- [ ] **Views**
  - [ ] Chat with citations and action confirmations.
  - [ ] Memory browser: view source, edit, approve, forget.
  - [ ] Issue Detail Page.
  - [ ] Board views: Kanban and Scrum (drag-and-drop with Vuedraggable), List, Calendar and Timeline.
  - [ ] List/Table View (Data Table with filtering).
  - [ ] Space Settings / Administration.
- [ ] **State Management**
  - [ ] Vue Query (TanStack Query for Vue) for API data.
  - [ ] VeeValidate + Yup for complex forms (Create Issue, Edit Workflow).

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
