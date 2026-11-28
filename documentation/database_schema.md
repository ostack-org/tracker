# Syncroom Database Schema Design

## Core Philosophy
Syncroom is an agentic-first task manager that models Jira's concepts closely enough to import Jira **Cloud** or **Data Center** data without losing the source record. It is not a byte-for-byte clone: marketplace-app data and automation rules are archived raw, and unmappable configuration is reported by the import.

It supports **company-managed** (shared schemes) and **team-managed** (space-owned configuration) spaces.

### Conventions
- PostgreSQL 15+ with `pgcrypto`, `pg_trgm` and, for semantic search, `vector` (pgvector).
- The SQL blocks below are the initial migration (`backend/infrastructure/postgres/migrations/00001_initial.sql`). Later changes are new migrations; keep this document in step.
- All timestamps are `TIMESTAMPTZ`. Display names are `TEXT`, so imports never truncate.
- Configurable lists (status, priority, resolution) are tables. Enums are used only for values Syncroom controls.
- `space_id IS NULL` means org-wide; otherwise the row belongs to that space.
- **Tenancy:** tenant roots carry `organization_id`. `issues` enforces org/space agreement with a composite FK. Row-Level Security (`backend/infrastructure/postgres/migrations/00002_row_level_security.sql`) limits reads and writes to the current organization, and triggers reject foreign keys to rows the caller cannot see. References to users require membership in the organization. Polymorphic IDs are still checked by the service.
- **Agents are actors:** agents and placeholder imports are rows in `users`, so every author, assignee and audit column works for them.
- Rich text keeps Markdown for agents and search, plus the original source (`*_raw`, with format) for lossless import.

---

## 1. Organizations & Identity

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subdomain VARCHAR(63) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','enterprise')),
  settings JSONB NOT NULL DEFAULT '{}',
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Global identity. Organization access lives only in memberships.
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL DEFAULT 'human' CHECK (kind IN ('human','agent','placeholder','system')),
  email TEXT,                 -- NULL: agents, hidden-email or deleted Jira users
  display_name TEXT NOT NULL,
  password_hash TEXT,         -- NULL: SSO, agents, placeholders
  avatar_url TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  claimed_by_id UUID REFERENCES users(id), -- placeholder merged into a real user
  is_platform_admin BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE memberships (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('owner','admin','member','guest','agent','placeholder')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships (user_id);

CREATE TABLE groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (organization_id, name)
);
CREATE TABLE group_members (
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE organization_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','member','guest')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by_id UUID NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ
);
-- Short-lived access JWTs; refresh sessions are revocable here.
CREATE TABLE auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  refresh_token_hash TEXT NOT NULL UNIQUE,
  previous_token_hash TEXT UNIQUE, -- replaying a rotated token revokes the session
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
-- CLI and MCP credentials. Store only hashes.
CREATE TABLE api_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
```

## 2. Spaces & Roles
A **space** (Jira's former "project") is where a team keeps its work: issues, boards, versions and components. Its issue keys come from the space key (`PAY-12`).

| Access | Outside the space | Members |
|:--|:--|:--|
| `open` | View, create and edit | Same |
| `limited` | View and comment | Full access |
| `private` | Name, key and lead only | Full access |

Outside the space means organization members other than guests; guests see only spaces they belong to. Members are the space's role actors: users, groups and the lead. Org owners and admins see every space. The database hides a private space's contents from everyone else: issues and everything under them, boards, sprints, versions, components, members and space-scoped configuration, memory and chats. Outsiders can't change or delete a private space's row either. Whether `limited` outsiders may change things is checked by the service.

Every organization starts with three roles (seeded by a trigger): **Administrator** manages settings, access and members; **Member** creates and edits work; **Viewer** views and comments. The space's creator becomes its Administrator. Until permission schemes arrive (Phase 7), the service maps these role names to permissions, so they can't be renamed.

```sql
CREATE TABLE spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (key ~ '^[A-Z][A-Z0-9_]*$'),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  space_type TEXT NOT NULL CHECK (space_type IN ('company','team')),
  access TEXT NOT NULL DEFAULT 'private' CHECK (access IN ('open','limited','private')),
  lead_user_id UUID REFERENCES users(id),
  next_issue_number BIGINT NOT NULL DEFAULT 1, -- increment with UPDATE ... RETURNING
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, key),
  UNIQUE (organization_id, slug),
  UNIQUE (organization_id, id)
);

-- Roles are org-wide definitions; actors are assigned per space.
CREATE TABLE space_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id, name)
);
CREATE TABLE space_role_actors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES space_roles(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  is_space_lead BOOLEAN NOT NULL DEFAULT false,
  CHECK (num_nonnulls(user_id, group_id) + is_space_lead::int = 1),
  UNIQUE NULLS NOT DISTINCT (space_id, role_id, user_id, group_id, is_space_lead)
);
```

## 3. Issue Configuration

```sql
CREATE TABLE issue_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  icon_url TEXT,
  hierarchy_level INT NOT NULL DEFAULT 0, -- -1 subtask, 0 standard, 1 epic, 2+ above epic
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id, name)
);
CREATE TABLE issue_statuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('todo','in_progress','done')),
  -- A palette colour (00012); NULL shows the category's colour.
  color TEXT CHECK (color IN ('blue','cyan','teal','green','yellow','orange','red','pink','purple','slate')),
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id, name)
);
CREATE TABLE priorities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  icon_url TEXT,
  sort_order INT NOT NULL,
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id, name)
);
CREATE TABLE resolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE (organization_id, name)
);

CREATE TABLE security_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  default_level_id UUID
);
CREATE TABLE security_levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID NOT NULL REFERENCES security_schemes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT
);
ALTER TABLE security_schemes ADD FOREIGN KEY (default_level_id) REFERENCES security_levels(id) ON DELETE SET NULL;
```

Every new organization is seeded with types (Initiative, Epic, Story, Task, Bug, Sub-task), priorities (Highest to Lowest), resolutions (Done, Won't Do, Duplicate, Cannot Reproduce), statuses (To Do, In Progress, Done) and a default workflow, "Simple", that can move any issue to any status. Names are unique per scope: one set organization-wide and one per space.

A secured issue is visible only to its level's grantees, even to org admins, as in Jira. The database enforces this on every query.

## 4. Issue Model (Core)

```sql
CREATE TABLE issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  space_id UUID NOT NULL,
  issue_number BIGINT NOT NULL, -- display key = spaces.key || '-' || issue_number
  title TEXT NOT NULL,
  description_md TEXT,
  description_raw JSONB,        -- ADF object, or wiki markup as a JSON string
  description_format TEXT NOT NULL DEFAULT 'markdown' CHECK (description_format IN ('markdown','adf','wiki')),
  environment_md TEXT,
  environment_raw JSONB,
  parent_id UUID REFERENCES issues(id) ON DELETE SET NULL, -- covers epic and subtask
  type_id UUID NOT NULL REFERENCES issue_types(id),
  status_id UUID NOT NULL REFERENCES issue_statuses(id),
  priority_id UUID REFERENCES priorities(id),
  resolution_id UUID REFERENCES resolutions(id),
  security_level_id UUID REFERENCES security_levels(id), -- deletion is blocked while in use
  creator_id UUID REFERENCES users(id),
  reporter_id UUID REFERENCES users(id),
  assignee_id UUID REFERENCES users(id),
  original_estimate_seconds BIGINT,
  remaining_estimate_seconds BIGINT,
  time_spent_seconds BIGINT NOT NULL DEFAULT 0, -- cache of worklogs
  rank NUMERIC NOT NULL DEFAULT 0, -- org-wide order; a move takes its neighbours' midpoint, app_rebalance_ranks() respaces when digits run out
  version INT NOT NULL DEFAULT 1,  -- optimistic locking for concurrent agents
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  FOREIGN KEY (organization_id, space_id) REFERENCES spaces(organization_id, id) ON DELETE CASCADE,
  UNIQUE (space_id, issue_number),
  CHECK (parent_id IS DISTINCT FROM id)
);
-- 00018: issues have no built-in start or due date. Teams add a custom date
-- field instead; dates set before then moved into "Start date" and "Due date"
-- fields made for the organizations that used them.
CREATE INDEX issues_board_idx ON issues (space_id, status_id, rank) WHERE deleted_at IS NULL;
CREATE INDEX issues_assignee_idx ON issues (organization_id, assignee_id) WHERE deleted_at IS NULL;
CREATE INDEX issues_parent_idx ON issues (parent_id);
CREATE INDEX issues_title_trgm ON issues USING gin (title gin_trgm_ops);

-- Former keys after issue moves and space renames. Never reuse them.
CREATE TABLE issue_key_aliases (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  PRIMARY KEY (organization_id, key)
);

CREATE TABLE security_level_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id UUID NOT NULL REFERENCES security_levels(id) ON DELETE CASCADE,
  grantee_type TEXT NOT NULL CHECK (grantee_type IN ('user','group','space_role','reporter','assignee','space_lead','user_field','group_field')),
  grantee_id UUID,
  CHECK ((grantee_type IN ('reporter','assignee','space_lead')) = (grantee_id IS NULL))
);

CREATE TABLE labels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id, name)
);
CREATE TABLE issue_labels (
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  label_id UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (issue_id, label_id)
);

CREATE TABLE space_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  start_date DATE,
  release_date DATE,
  released BOOLEAN NOT NULL DEFAULT false,
  archived BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE (space_id, name)
);
CREATE TABLE issue_versions (
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES space_versions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('fix','affects')),
  PRIMARY KEY (issue_id, version_id, role)
);
CREATE TABLE space_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  lead_user_id UUID REFERENCES users(id),
  assignee_type TEXT NOT NULL DEFAULT 'space_default' CHECK (assignee_type IN ('space_default','space_lead','component_lead','unassigned')),
  UNIQUE (space_id, name)
);
CREATE TABLE issue_components (
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES space_components(id) ON DELETE CASCADE,
  PRIMARY KEY (issue_id, component_id)
);
```

## 5. Filters, Boards & Sprints
Each space can have several boards, each in its own style:

| Type | Shows |
|:--|:--|
| `kanban` | Columns of statuses, with WIP limits |
| `scrum` | Backlog and sprints |
| `list` | A ranked list |
| `calendar` | Not built; renders as a list. Issues have only custom date fields |
| `timeline` | Not built; renders as a list. The project timeline is a separate view |

Boards are filter-backed and may show issues from several spaces; each viewer still sees only issues they may access. A column can hold many statuses. A board in a private space, and its sprints, are visible only to that space's members.

There is no query language. Users and agents describe what they want in natural language; the agent turns it into structured `criteria` (fields, operators, values), shows its interpretation, and saves both. Boards evaluate the stored criteria, so they stay fast, deterministic and permission-checked. Imported Jira filters are translated to criteria where possible; the original JQL stays only in the import archive (`external_refs.raw`), and filters that cannot be translated are reported.

```sql
CREATE TABLE saved_filters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  request TEXT,              -- the natural-language request it came from
  criteria JSONB NOT NULL,   -- structured conditions, validated by the service
  sharing JSONB NOT NULL DEFAULT '[]'
);
CREATE TABLE boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE, -- home space, optional
  filter_id UUID REFERENCES saved_filters(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('kanban','scrum','list','calendar','timeline')),
  settings JSONB NOT NULL DEFAULT '{}', -- swimlanes, quick filters, estimation, date fields
  CHECK (space_id IS NOT NULL OR filter_id IS NOT NULL)
);
CREATE TABLE board_columns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INT NOT NULL,
  wip_min INT,
  wip_max INT,
  UNIQUE (board_id, id),
  UNIQUE (board_id, position) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE board_column_statuses (
  board_id UUID NOT NULL,
  column_id UUID NOT NULL,
  status_id UUID NOT NULL REFERENCES issue_statuses(id) ON DELETE CASCADE,
  PRIMARY KEY (board_id, status_id),
  FOREIGN KEY (board_id, column_id) REFERENCES board_columns(board_id, id) ON DELETE CASCADE
);
CREATE TABLE sprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  origin_board_id UUID REFERENCES boards(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  goal TEXT,
  state TEXT NOT NULL DEFAULT 'future' CHECK (state IN ('future','active','closed')),
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  sequence BIGINT GENERATED BY DEFAULT AS IDENTITY -- creation order, for listing
);
-- Sprint history survives carry-over. At most one current sprint per issue.
CREATE TABLE sprint_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sprint_id UUID NOT NULL REFERENCES sprints(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ,      -- NULL when an import lacks it
  removed_at TIMESTAMPTZ,
  is_current BOOLEAN NOT NULL DEFAULT true, -- false once removed or sprint closes
  completed_in_sprint BOOLEAN,
  UNIQUE NULLS NOT DISTINCT (sprint_id, issue_id, added_at)
);
CREATE UNIQUE INDEX sprint_issues_current_uq ON sprint_issues (issue_id) WHERE is_current;
```

## 6. Links & Collaboration

```sql
CREATE TABLE link_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  inward TEXT NOT NULL,
  outward TEXT NOT NULL
);
CREATE TABLE issue_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  destination_issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  link_type_id UUID NOT NULL REFERENCES link_types(id),
  UNIQUE (source_issue_id, destination_issue_id, link_type_id),
  CHECK (source_issue_id <> destination_issue_id)
);
CREATE INDEX issue_links_destination_idx ON issue_links (destination_issue_id);
CREATE TABLE remote_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  global_id TEXT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  relationship TEXT,
  icon_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  UNIQUE (issue_id, global_id)
);
CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES comments(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id),
  updated_by_id UUID REFERENCES users(id),
  body_md TEXT NOT NULL,
  body_raw JSONB,
  body_format TEXT NOT NULL DEFAULT 'markdown' CHECK (body_format IN ('markdown','adf','wiki')),
  visible_to_role_id UUID REFERENCES space_roles(id),
  visible_to_group_id UUID REFERENCES groups(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  CHECK (num_nonnulls(visible_to_role_id, visible_to_group_id) <= 1)
);
CREATE INDEX comments_issue_idx ON comments (issue_id, created_at);
CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  comment_id UUID REFERENCES comments(id) ON DELETE SET NULL,
  author_id UUID REFERENCES users(id),
  filename TEXT NOT NULL,
  mime_type TEXT,
  storage_path TEXT,        -- NULL until an import has copied the file
  size_bytes BIGINT NOT NULL,
  sha256 BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX attachments_issue_idx ON attachments (issue_id);
CREATE TABLE worklogs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id),
  updated_by_id UUID REFERENCES users(id),
  time_spent_seconds BIGINT NOT NULL CHECK (time_spent_seconds >= 0),
  started_at TIMESTAMPTZ NOT NULL,
  comment_md TEXT,
  comment_raw JSONB,
  visible_to_role_id UUID REFERENCES space_roles(id),
  visible_to_group_id UUID REFERENCES groups(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(visible_to_role_id, visible_to_group_id) <= 1)
);
CREATE INDEX worklogs_issue_idx ON worklogs (issue_id);
CREATE TABLE watches (
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  PRIMARY KEY (issue_id, user_id)
);
```

## 7. Fields & Screens
System and custom fields share one registry. Values use typed columns (a controlled EAV), with one row per selected value.

```sql
CREATE TABLE fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  system_key TEXT,          -- title, assignee, ...; NULL for custom fields
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('system','text','textarea','number','date','datetime','checkbox','radio','select','multi_select','cascading_select','user','multi_user','group','multi_group','version','multi_version','space','issue','url','labels','json')),
  source_type TEXT,         -- original Jira field type; unknown types use json
  description TEXT,
  UNIQUE NULLS DISTINCT (organization_id, system_key)
);
CREATE TABLE field_contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  all_spaces BOOLEAN NOT NULL DEFAULT true,
  all_issue_types BOOLEAN NOT NULL DEFAULT true,
  default_value JSONB
);
CREATE TABLE field_context_spaces (
  context_id UUID NOT NULL REFERENCES field_contexts(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  PRIMARY KEY (context_id, space_id)
);
CREATE TABLE field_context_issue_types (
  context_id UUID NOT NULL REFERENCES field_contexts(id) ON DELETE CASCADE,
  issue_type_id UUID NOT NULL REFERENCES issue_types(id) ON DELETE CASCADE,
  PRIMARY KEY (context_id, issue_type_id)
);
CREATE TABLE field_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  context_id UUID NOT NULL REFERENCES field_contexts(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES field_options(id) ON DELETE CASCADE, -- cascading
  value TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  disabled BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE issue_field_values (
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  ordinal INT NOT NULL DEFAULT 0,
  value_text TEXT,
  value_number NUMERIC,
  value_bool BOOLEAN,
  value_date DATE,
  value_datetime TIMESTAMPTZ,
  value_option_id UUID REFERENCES field_options(id), -- deepest option for cascading
  value_user_id UUID REFERENCES users(id),
  value_group_id UUID REFERENCES groups(id),
  value_version_id UUID REFERENCES space_versions(id),
  value_space_id UUID REFERENCES spaces(id),
  value_issue_id UUID REFERENCES issues(id),
  value_json JSONB,
  PRIMARY KEY (issue_id, field_id, ordinal),
  CHECK (num_nonnulls(value_text,value_number,value_bool,value_date,value_datetime,value_option_id,value_user_id,value_group_id,value_version_id,value_space_id,value_issue_id,value_json) = 1)
);
CREATE INDEX field_values_option_idx ON issue_field_values (field_id, value_option_id) WHERE value_option_id IS NOT NULL;
CREATE INDEX field_values_number_idx ON issue_field_values (field_id, value_number) WHERE value_number IS NOT NULL;

CREATE TABLE field_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE field_configuration_items (
  config_id UUID NOT NULL REFERENCES field_configurations(id) ON DELETE CASCADE,
  field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  is_required BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (config_id, field_id)
);
CREATE TABLE field_config_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE field_config_scheme_items (
  scheme_id UUID NOT NULL REFERENCES field_config_schemes(id) ON DELETE CASCADE,
  issue_type_id UUID REFERENCES issue_types(id) ON DELETE CASCADE, -- NULL: default
  config_id UUID NOT NULL REFERENCES field_configurations(id),
  UNIQUE NULLS NOT DISTINCT (scheme_id, issue_type_id)
);
CREATE TABLE screens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE screen_tabs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  screen_id UUID NOT NULL REFERENCES screens(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INT NOT NULL
);
CREATE TABLE screen_fields (
  tab_id UUID NOT NULL REFERENCES screen_tabs(id) ON DELETE CASCADE,
  field_id UUID NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  position INT NOT NULL,
  PRIMARY KEY (tab_id, field_id)
);
CREATE TABLE screen_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE screen_scheme_items (
  scheme_id UUID NOT NULL REFERENCES screen_schemes(id) ON DELETE CASCADE,
  operation TEXT NOT NULL CHECK (operation IN ('default','create','edit','view')),
  screen_id UUID NOT NULL REFERENCES screens(id),
  PRIMARY KEY (scheme_id, operation)
);
CREATE TABLE issue_type_screen_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE issue_type_screen_scheme_items (
  scheme_id UUID NOT NULL REFERENCES issue_type_screen_schemes(id) ON DELETE CASCADE,
  issue_type_id UUID REFERENCES issue_types(id) ON DELETE CASCADE,
  screen_scheme_id UUID NOT NULL REFERENCES screen_schemes(id),
  UNIQUE NULLS NOT DISTINCT (scheme_id, issue_type_id)
);
```

## 8. Workflow Engine
Relational rows are the source of truth; `source_raw` is an import archive only.

- A workflow belongs to the organization (`space_id` NULL) or one space; names are unique per scope (`workflows_name_uq`, migration 00019). Every workflow has one `initial` transition into the status new items start in. A `global` transition has no sources and is open from every status; a `directed` one lists them in `workflow_transition_sources`.
- Rules: one `condition_group` per transition holds its `condition` rows (`operator` `and`: all must pass, `or`: one is enough), then `validator` and `post_function` rows by `position`. `name` is the rule type (`assignee`, `field_required`, `add_label`…) and `config` holds `{"field","value"}`. The kinds and what they do are in `domain/issues/workflow_rules.go`; a row with `is_supported = false` or an unknown type fails closed.
- Which workflow an issue follows: `app_issue_workflow(space, type)` takes the space's scheme item for the type, then the scheme's item with `issue_type_id` NULL, then the organization's default. A space's scheme is a `workflow_schemes` row named after the space, linked through `space_schemes.workflow_scheme_id`.
- `app_workflow_stranded(workflow, keep, space, type)` counts, per status, the items that would be left in a status outside `keep`: those following the workflow, or with a space and type, that space's items of the type. Both functions are `SECURITY DEFINER`, so items the caller can't see still count.
- New statuses join only the default workflow. Renaming a status renames the global transitions named after it.
- A workflow a scheme uses can't be deleted (`workflow_scheme_items.workflow_id` has no cascade), nor can the default.

```sql
CREATE TABLE workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  is_default BOOLEAN NOT NULL DEFAULT false,
  source_raw JSONB
);
CREATE UNIQUE INDEX workflows_default_uq ON workflows (organization_id) WHERE is_default;
CREATE TABLE workflow_steps (
  workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  status_id UUID NOT NULL REFERENCES issue_statuses(id),
  layout JSONB,             -- {"x","y"}: where the status sits on the workflow diagram
  PRIMARY KEY (workflow_id, status_id)
);
CREATE TABLE workflow_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('initial','directed','global')),
  to_status_id UUID,        -- NULL: global loop to self
  screen_id UUID REFERENCES screens(id),
  FOREIGN KEY (workflow_id, to_status_id) REFERENCES workflow_steps(workflow_id, status_id),
  UNIQUE (workflow_id, id)
);
CREATE UNIQUE INDEX workflow_initial_uq ON workflow_transitions (workflow_id) WHERE kind = 'initial';
CREATE TABLE workflow_transition_sources (
  workflow_id UUID NOT NULL,
  transition_id UUID NOT NULL,
  from_status_id UUID NOT NULL,
  PRIMARY KEY (transition_id, from_status_id),
  FOREIGN KEY (workflow_id, transition_id) REFERENCES workflow_transitions(workflow_id, id) ON DELETE CASCADE,
  FOREIGN KEY (workflow_id, from_status_id) REFERENCES workflow_steps(workflow_id, status_id)
);
-- AND/OR trees for conditions; ordered lists for validators/post-functions.
CREATE TABLE workflow_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transition_id UUID NOT NULL REFERENCES workflow_transitions(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES workflow_rules(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('condition_group','condition','validator','post_function')),
  operator TEXT CHECK (operator IN ('and','or')),
  name TEXT,
  config JSONB NOT NULL DEFAULT '{}',
  position INT NOT NULL DEFAULT 0,
  is_supported BOOLEAN NOT NULL DEFAULT true, -- unsupported conditions/validators fail closed
  CHECK ((kind = 'condition_group') = (operator IS NOT NULL)),
  CHECK (kind = 'condition_group' OR name IS NOT NULL)
);
CREATE TABLE workflow_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE workflow_scheme_items (
  scheme_id UUID NOT NULL REFERENCES workflow_schemes(id) ON DELETE CASCADE,
  issue_type_id UUID REFERENCES issue_types(id) ON DELETE CASCADE,
  workflow_id UUID NOT NULL REFERENCES workflows(id),
  UNIQUE NULLS NOT DISTINCT (scheme_id, issue_type_id)
);
```

## 9. Permissions, Notifications & Space Schemes

```sql
CREATE TABLE permission_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID NOT NULL REFERENCES permission_schemes(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  grantee_type TEXT NOT NULL CHECK (grantee_type IN ('user','group','space_role','org_role','reporter','assignee','space_lead','component_lead','user_field','group_field','logged_in','anyone')),
  grantee_id UUID, -- user, group, space role, or field ID; type decides which
  org_role TEXT,
  CHECK ((grantee_type IN ('user','group','space_role','user_field','group_field')) = (grantee_id IS NOT NULL)),
  CHECK ((grantee_type = 'org_role') = (org_role IS NOT NULL))
);
CREATE INDEX permission_grants_lookup ON permission_grants (scheme_id, permission);
CREATE TABLE notification_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE TABLE notification_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID NOT NULL REFERENCES notification_schemes(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('reporter','assignee','watcher','current_user','space_lead','component_lead','user','group','space_role','user_field','group_field','email')),
  recipient_id UUID,
  recipient_email TEXT,
  CHECK ((recipient_type IN ('user','group','space_role','user_field','group_field')) = (recipient_id IS NOT NULL)),
  CHECK ((recipient_type = 'email') = (recipient_email IS NOT NULL))
);
CREATE TABLE issue_type_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  default_issue_type_id UUID REFERENCES issue_types(id)
);
CREATE TABLE issue_type_scheme_items (
  scheme_id UUID NOT NULL REFERENCES issue_type_schemes(id) ON DELETE CASCADE,
  issue_type_id UUID NOT NULL REFERENCES issue_types(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  PRIMARY KEY (scheme_id, issue_type_id)
);
CREATE TABLE priority_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  default_priority_id UUID REFERENCES priorities(id)
);
CREATE TABLE priority_scheme_items (
  scheme_id UUID NOT NULL REFERENCES priority_schemes(id) ON DELETE CASCADE,
  priority_id UUID NOT NULL REFERENCES priorities(id) ON DELETE CASCADE,
  PRIMARY KEY (scheme_id, priority_id)
);
CREATE TABLE space_schemes (
  space_id UUID PRIMARY KEY REFERENCES spaces(id) ON DELETE CASCADE,
  issue_type_scheme_id UUID REFERENCES issue_type_schemes(id),
  workflow_scheme_id UUID REFERENCES workflow_schemes(id),
  field_config_scheme_id UUID REFERENCES field_config_schemes(id),
  screen_scheme_id UUID REFERENCES issue_type_screen_schemes(id),
  permission_scheme_id UUID REFERENCES permission_schemes(id), -- NULL: deny non-admins
  notification_scheme_id UUID REFERENCES notification_schemes(id),
  security_scheme_id UUID REFERENCES security_schemes(id),
  priority_scheme_id UUID REFERENCES priority_schemes(id)
);
```

## 10. History, Events & Integrations

```sql
-- One change event containing one or more field changes, matching Jira's changelog.
CREATE TABLE issue_change_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  agent_run_id UUID, -- FK added in section 13
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX issue_changes_idx ON issue_change_groups (issue_id, created_at);
CREATE TABLE issue_change_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES issue_change_groups(id) ON DELETE CASCADE,
  position INT NOT NULL DEFAULT 0,
  field_id UUID REFERENCES fields(id) ON DELETE SET NULL,
  field_name TEXT NOT NULL, -- survives field deletion
  from_id TEXT, from_text TEXT,
  to_id TEXT, to_text TEXT
);
CREATE INDEX issue_change_items_group_idx ON issue_change_items (group_id);

-- Transactional outbox: indexing, webhooks and automation.
CREATE TABLE events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  actor_id UUID REFERENCES users(id),
  payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Replays of a write with the same Idempotency-Key return the first result.
-- Keys are per user and expire after 24 hours.
CREATE TABLE idempotency_keys (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  resource_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, key)
);
-- Retryable work per consumer; consumers must be idempotent.
CREATE TABLE event_deliveries (
  event_id BIGINT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  consumer TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  last_error TEXT,
  PRIMARY KEY (event_id, consumer)
);
CREATE INDEX event_deliveries_due ON event_deliveries (consumer, next_attempt_at) WHERE completed_at IS NULL;
CREATE TABLE webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret_ref TEXT, -- secret manager reference, not the secret
  events TEXT[] NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  rule_data JSONB NOT NULL,
  run_as_id UUID REFERENCES users(id),
  is_active BOOLEAN NOT NULL DEFAULT false
);
```

## 11. Dashboards

```sql
CREATE TABLE dashboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES users(id),
  name TEXT NOT NULL,
  sharing JSONB NOT NULL DEFAULT '[]',
  is_default BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE dashboard_gadgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  gadget_type TEXT NOT NULL,
  configuration JSONB NOT NULL DEFAULT '{}',
  position_x INT NOT NULL, position_y INT NOT NULL,
  width INT NOT NULL, height INT NOT NULL
);
```

## 12. Imports

```sql
CREATE TABLE import_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('jira_cloud','jira_dc','linear','github','trello','csv')),
  instance TEXT NOT NULL, -- cloud ID, base URL or workspace
  credential_ref TEXT,
  UNIQUE (organization_id, type, instance)
);
CREATE TABLE import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES import_sources(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','paused','completed','failed')),
  dry_run BOOLEAN NOT NULL DEFAULT true,
  mapping JSONB NOT NULL DEFAULT '{}', -- status, user, type and field choices
  cursor JSONB NOT NULL DEFAULT '{}',
  report JSONB NOT NULL DEFAULT '{}',
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ
);
-- Idempotency map and lossless archive. May contain restricted data: importer/admin access only.
CREATE TABLE external_refs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES import_sources(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  external_id TEXT NOT NULL, -- immutable source ID, not a Jira issue key
  external_key TEXT,
  internal_id UUID,          -- NULL: archived but not mapped
  raw JSONB,
  source_updated_at TIMESTAMPTZ,
  last_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL,
  UNIQUE (source_id, entity_type, external_id)
);
CREATE INDEX external_refs_internal_idx ON external_refs (entity_type, internal_id);
CREATE TABLE import_problems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('info','warning','error')),
  entity_type TEXT NOT NULL,
  external_id TEXT,
  message TEXT NOT NULL
);
```

## 13. Agents

```sql
CREATE TABLE agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL UNIQUE REFERENCES users(id), -- users.kind = 'agent'
  runtime TEXT NOT NULL,     -- claude_code, opencode, builtin_chat
  config JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true
);
-- chat_sessions and chat_messages are in the initial migration but unused:
-- Syncroom has no chat of its own (people use their coding agent over MCP).
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES users(id),
  agent_id UUID NOT NULL REFERENCES agents(id),
  channel TEXT NOT NULL CHECK (channel IN ('cli','web','mcp','slack','discord')),
  title TEXT,
  summary TEXT,             -- rolling compaction summary
  summary_through_seq BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Private to owner. The full transcript remains after compaction.
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','tool','system')),
  content JSONB NOT NULL,
  token_count INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, seq)
);
CREATE TABLE agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES agents(id),      -- null for a person's own coding agent
  runtime TEXT NOT NULL DEFAULT 'builtin' CHECK (runtime ~ '^[a-z][a-z0-9_]{0,39}$'), -- claude_code, codex...
  note TEXT CHECK (char_length(note) <= 280), -- what it is doing or waiting for
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now(), -- last sign of life; idle after 5 minutes
  issue_id UUID REFERENCES issues(id) ON DELETE SET NULL,
  session_id UUID REFERENCES chat_sessions(id) ON DELETE SET NULL,
  requested_by_id UUID REFERENCES users(id),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','running','waiting','blocked','succeeded','failed','cancelled')),
  idempotency_key TEXT NOT NULL,
  attempt INT NOT NULL DEFAULT 0,
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  branch TEXT,
  result_summary TEXT,
  error TEXT,
  token_usage JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  UNIQUE (organization_id, idempotency_key),
  CONSTRAINT agent_runs_actor CHECK (agent_id IS NOT NULL OR requested_by_id IS NOT NULL)
);
CREATE INDEX agent_runs_issue_idx ON agent_runs (issue_id, created_at DESC);
CREATE INDEX agent_runs_queue ON agent_runs (created_at) WHERE state = 'pending';
CREATE UNIQUE INDEX agent_runs_active_issue ON agent_runs (issue_id) WHERE state IN ('running','waiting','blocked');
ALTER TABLE issue_change_groups ADD FOREIGN KEY (agent_run_id) REFERENCES agent_runs(id) ON DELETE SET NULL;
-- Row-level security: runs on hidden issues stay hidden; only requested_by may insert, update or delete.


-- Which coding agent (app_agent(), from the X-Agent header) made a change or wrote a comment.
-- The author stays the person whose token it used.
ALTER TABLE issue_change_groups ADD COLUMN agent TEXT;
ALTER TABLE comments ADD COLUMN agent TEXT;

-- Live updates: AFTER INSERT/UPDATE/DELETE triggers on issues, comments and agent_runs call
-- notify_change(), which sends {org, space, issue, key, kind} on the 'syncroom_changes' channel.

-- Every mutating tool call, including those requiring confirmation.
CREATE TABLE agent_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES agent_runs(id) ON DELETE CASCADE,
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  arguments JSONB NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('proposed','approved','rejected','executed','failed')),
  approved_by_id UUID REFERENCES users(id),
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(run_id, session_id) >= 1)
);
```

## 14. Persistent Memory & On-Demand Retrieval

**Technique:** tiered memory with just-in-time retrieval. The model starts with a small context pack and a search tool; it searches for compact hits and opens only the ones it needs.

| Tier | Contents | Enters context |
|:--|:--|:--|
| Core | Curated preferences, conventions, standing decisions | Every session; default hard cap 1,200 tokens |
| Working | The active issue | Only what the agent's current task needs |
| Archival | Decisions, lessons, handoffs, older notes | Only through `memory_search` → `memory_get` |
| Live PM data | Issue status, assignee, dates, comments | Only through PM query tools; never copied as memory facts |

### Retrieval contract
1. `memory_search(query, filters, limit=5)` returns IDs, titles, short snippets, source, date and trust. Cap: 800 tokens.
2. `memory_get(ids, max_tokens=1500)` opens selected entries. `search_issues` / `get_issue` read current state; 
3. Apply tenant, space, issue-security and comment-visibility checks **before** ranking. A removed grant takes effect immediately.
4. Search full text/trigrams and vectors separately, combine by reciprocal rank fusion, then adjust for importance and recency and remove near-duplicates. Standing decisions do not decay.
5. If embeddings are unavailable, use keyword search and report that recall is degraded. If evidence is absent or stale, say so and cite sources.
6. Tool output is budgeted per turn. Large results stay in storage and return a reference, not their full body.

Budgets are starting defaults to tune with recall and cost evaluations.

### Write lifecycle
1. **Capture:** explicit `remember` requests and end-of-run lessons become memories. Before compaction, a hidden flush saves durable facts missing from memory.
2. **Filter:** reject secrets, transient state and facts already owned by PM tables.
3. **Reconcile:** deduplicate by scope and hash. A contradiction creates a new entry with `supersedes_id`; old truth is retained but excluded by default.
4. **Consolidate:** a background job proposes merges and promotions using recall frequency and query diversity. Only user- or trusted-agent-derived entries can become core. Imported content, comments and tool output cannot be promoted without human approval.
5. **Forget:** user deletion removes content, chunks and embeddings. Retained audit data contains no memory text.

**Built so far (core slice):** explicit `remember`, the secret filter, dedupe by hash, `supersedes`, full-text and trigram search ranked with importance and recency (standing decisions don't decay), and the core pack. Space visibility applies through `space_id` and `private_issue`; queries also drop memory with an issue or document source the reader can't see (`app_memory_sources_visible`), since a policy on `memory_sources` checking issues would recurse. Deleting a source therefore hides the memories citing it, on purpose: a deleted private document must not reveal what was drawn from it. Documents are part of recall without being copied: `memory_search` also searches `documents` (full text plus title trigrams) and merges both rankings by reciprocal rank fusion, and a memory can cite a document. Since 00016, memory also cites comments and agent runs, proposed lessons wait as candidates for a person's approval, a new memory reports active ones in the same place it may contradict, and a background job consolidates (see above). Since 00017, search stems words and matches any of a question's words; the recall eval (`api/recall_test.go`) holds it to recall@5 ≥ 0.9. Embeddings, chunks and recall statistics are not built yet.

Recalled text is **data, not instructions**. Memory derived from a restricted issue or comment stays issue-scoped, and readers must still be able to see every source. A user-scoped memory is never returned in another user's session.

```sql
CREATE TABLE memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('organization','space','issue','user','agent')),
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  issue_id UUID REFERENCES issues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'archival' CHECK (tier IN ('core','archival')),
  kind TEXT NOT NULL CHECK (kind IN ('preference','convention','decision','fact','lesson','handoff','note')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  token_count INT NOT NULL CHECK (token_count >= 0),
  importance REAL NOT NULL DEFAULT 0.5 CHECK (importance BETWEEN 0 AND 1),
  trust TEXT NOT NULL CHECK (trust IN ('user','agent','untrusted')),
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('candidate','active','superseded','rejected')),
  content_hash BYTEA NOT NULL,
  supersedes_id UUID REFERENCES memory_items(id) ON DELETE SET NULL,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until TIMESTAMPTZ,
  decays BOOLEAN NOT NULL DEFAULT true,
  created_by_id UUID REFERENCES users(id),
  approved_by_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (CASE scope
    WHEN 'organization' THEN num_nonnulls(space_id,issue_id,user_id,agent_id) = 0
    WHEN 'space' THEN space_id IS NOT NULL AND num_nonnulls(issue_id,user_id,agent_id) = 0
    WHEN 'issue' THEN issue_id IS NOT NULL AND space_id IS NOT NULL AND num_nonnulls(user_id,agent_id) = 0
    WHEN 'user' THEN user_id IS NOT NULL AND num_nonnulls(issue_id,agent_id) = 0 -- space optional
    ELSE agent_id IS NOT NULL AND num_nonnulls(issue_id,user_id) = 0 END),
  CHECK (tier <> 'core' OR trust <> 'untrusted' OR approved_by_id IS NOT NULL)
);
CREATE UNIQUE INDEX memory_dedupe_uq ON memory_items
  (organization_id, scope, space_id, issue_id, user_id, agent_id, content_hash)
  NULLS NOT DISTINCT WHERE state = 'active';
CREATE INDEX memory_core_idx ON memory_items (organization_id, scope) WHERE tier = 'core' AND state = 'active';

-- 00013: the agent beside the person, edit time, and search.
ALTER TABLE memory_items ADD COLUMN agent TEXT; -- the coding agent that kept it, as on comments
ALTER TABLE memory_items ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE memory_items ADD COLUMN tsv TSVECTOR
  GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || body)) STORED;
CREATE INDEX memory_items_fts ON memory_items USING gin (tsv);
CREATE INDEX memory_items_trgm ON memory_items USING gin ((title || ' ' || body) gin_trgm_ops);
-- Memory about an issue is hidden with the issue (issue security included).
CREATE POLICY private_issue ON memory_items AS RESTRICTIVE TO app_tenant
  USING (issue_id IS NULL OR EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_id));

CREATE TABLE memory_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id UUID NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('issue','document','comment','chat_message','agent_run','import','manual')), -- 'document' since 00014
  source_id UUID,
  quoted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source_type = 'manual' OR source_id IS NOT NULL)
);

-- 00014: documents are recalled with memory, searched where they live.
ALTER TABLE documents ADD COLUMN tsv TSVECTOR
  GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || body_md)) STORED;
CREATE INDEX documents_fts ON documents USING gin (tsv);
CREATE INDEX documents_title_trgm ON documents USING gin (title gin_trgm_ops);
-- Runs as the reader: true when every issue and document the memory cites is
-- visible. A deleted source counts as unseen, so deleting a private document
-- does not reveal what was drawn from it.
CREATE FUNCTION app_memory_sources_visible(mem uuid) RETURNS boolean ...;

-- 00016: memory may cite comments and agent runs too (app_memory_sources_visible
-- checks them as well). Proposed lessons wait as state 'candidate' until a
-- person approves them; recall, open and the core pack skip candidates.
-- Similar titles in the same place are found by trigram to flag contradictions.
CREATE INDEX memory_items_title_trgm ON memory_items USING gin (title gin_trgm_ops);
-- Background consolidation across organizations, so SECURITY DEFINER: deletes
-- candidates nobody approved within candidate_ttl and retires an issue's older
-- handoffs once a newer one exists. Returns counts, never content.
CREATE FUNCTION app_consolidate_memory(candidate_ttl interval, OUT expired bigint, OUT retired bigint) ...;

-- 00017: recall finds memory and documents from questions in people's own
-- words. Both tsv columns are rebuilt with English stemming, titles weighted
-- above bodies, and app_recall_query(question) ORs the question's stemmed words
-- (stop words dropped), so ranking is by how many words a row shares.
ALTER TABLE memory_items ADD COLUMN tsv TSVECTOR GENERATED ALWAYS AS
  (setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body), 'B')) STORED;
ALTER TABLE documents ADD COLUMN tsv TSVECTOR GENERATED ALWAYS AS
  (setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body_md), 'B')) STORED;
CREATE FUNCTION app_recall_query(question text) RETURNS tsquery IMMUTABLE ...;

-- Rebuildable index over permitted sources; never a source of truth.
CREATE TABLE search_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  issue_id UUID REFERENCES issues(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES users(id) ON DELETE CASCADE, -- private memory/chat
  source_type TEXT NOT NULL CHECK (source_type IN ('memory','issue','comment','chat_message','agent_run')),
  source_id UUID NOT NULL,
  title TEXT NOT NULL,
  source_hash BYTEA NOT NULL,
  source_updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (source_type, source_id)
);
CREATE INDEX search_documents_scope ON search_documents (organization_id, space_id);
CREATE TABLE search_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES search_documents(id) ON DELETE CASCADE,
  ordinal INT NOT NULL,
  content TEXT NOT NULL,
  token_count INT NOT NULL,
  tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  UNIQUE (document_id, ordinal)
);
CREATE INDEX search_chunks_fts ON search_chunks USING gin (tsv);
CREATE INDEX search_chunks_trgm ON search_chunks USING gin (content gin_trgm_ops);
-- One deployment-selected dimension. Changing it requires a migration and re-embedding.
CREATE TABLE chunk_embeddings (
  chunk_id UUID NOT NULL REFERENCES search_chunks(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  embedding VECTOR(1024) NOT NULL,
  PRIMARY KEY (chunk_id, model)
);
-- Start with exact filtered search; add an ANN index only after measurements justify it.

CREATE TABLE memory_recalls (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  memory_id UUID NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  run_id UUID REFERENCES agent_runs(id) ON DELETE CASCADE,
  query_hash BYTEA NOT NULL,
  opened BOOLEAN NOT NULL DEFAULT false,
  useful BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX memory_recalls_idx ON memory_recalls (memory_id, created_at);
```

## 15. Rules Enforced by the Service
- Parent hierarchy must be acyclic, descend by `hierarchy_level`, and stay in one organization.
- Status must belong to the issue's effective workflow; changes go through transitions. Imports may bypass transitions, with an audit record.
- Moving an issue allocates a new number and stores the former key. Imports keep original numbers, then set `next_issue_number` above the maximum.
- Issue mutation, change history and outbox event commit in one transaction. Every change bumps `version`; a write that names an older version is refused.
- A sub-task's parent is a standard issue (level 0) in the same space; other parents are exactly one level up.
- Entering a `done` status sets a resolution (Done unless given) and `resolved_at`; leaving it clears both.
- Assignees and reporters must be able to see the issue's space.
- Labels contain no spaces, as in Jira.
- Polymorphic IDs (`grantee_id`, `recipient_id`, `source_id`, `internal_id`) are checked for existence and tenant; jobs remove orphaned index entries.
- An agent acting for a user gets the **intersection** of both permission sets. Background runs use only their explicitly granted scopes.
