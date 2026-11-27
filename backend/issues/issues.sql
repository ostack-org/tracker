-- Issues run as app_tenant: RLS already hides private spaces and secured issues.

-- name: FindIssue :one
SELECT i.id FROM issues i JOIN spaces s ON s.id = i.space_id
WHERE s.key = sqlc.arg(space_key) AND i.issue_number = sqlc.arg(number) AND i.deleted_at IS NULL
UNION ALL
SELECT a.issue_id FROM issue_key_aliases a JOIN issues i ON i.id = a.issue_id
WHERE a.key = sqlc.arg(key) AND i.deleted_at IS NULL
LIMIT 1;

-- name: GetIssue :one
SELECT i.id, (s.key || '-' || i.issue_number)::text AS key, s.key AS space_key, i.space_id, i.title, i.description_md,
  i.type_id, t.name AS type_name, t.hierarchy_level,
  i.status_id, st.name AS status_name, st.category AS status_category,
  i.priority_id, p.name AS priority_name, i.resolution_id, r.name AS resolution_name,
  i.assignee_id, au.display_name AS assignee_name, i.reporter_id, ru.display_name AS reporter_name,
  i.creator_id, cu.display_name AS creator_name,
  i.parent_id, ps.key AS parent_space_key, pi.issue_number AS parent_number, pi.title AS parent_title,
  i.security_level_id, i.start_date, i.due_date, i.version, i.created_at, i.updated_at, i.resolved_at
FROM issues i
JOIN spaces s ON s.id = i.space_id
JOIN issue_types t ON t.id = i.type_id
JOIN issue_statuses st ON st.id = i.status_id
LEFT JOIN priorities p ON p.id = i.priority_id
LEFT JOIN resolutions r ON r.id = i.resolution_id
LEFT JOIN users au ON au.id = i.assignee_id
LEFT JOIN users ru ON ru.id = i.reporter_id
LEFT JOIN users cu ON cu.id = i.creator_id
LEFT JOIN issues pi ON pi.id = i.parent_id AND pi.deleted_at IS NULL
LEFT JOIN spaces ps ON ps.id = pi.space_id
WHERE i.id = $1 AND i.deleted_at IS NULL;

-- name: ListChildren :many
SELECT (s.key || '-' || i.issue_number)::text AS key, i.title, t.name AS type_name, st.name AS status_name, st.category AS status_category
FROM issues i JOIN spaces s ON s.id = i.space_id
JOIN issue_types t ON t.id = i.type_id JOIN issue_statuses st ON st.id = i.status_id
WHERE i.parent_id = $1 AND i.deleted_at IS NULL
ORDER BY i.rank, i.created_at;

-- name: ListIssueLabels :many
SELECT l.name FROM issue_labels il JOIN labels l ON l.id = il.label_id WHERE il.issue_id = $1 ORDER BY l.name;

-- name: ListIssues :many
SELECT (s.key || '-' || i.issue_number)::text AS key, i.title, t.name AS type_name, st.name AS status_name,
  st.category AS status_category, p.name AS priority_name, i.assignee_id, au.display_name AS assignee_name,
  i.issue_number, i.updated_at
FROM issues i
JOIN spaces s ON s.id = i.space_id
JOIN issue_types t ON t.id = i.type_id
JOIN issue_statuses st ON st.id = i.status_id
LEFT JOIN priorities p ON p.id = i.priority_id
LEFT JOIN users au ON au.id = i.assignee_id
WHERE i.space_id = sqlc.arg(space_id) AND i.deleted_at IS NULL
  AND (sqlc.narg(status_category)::text IS NULL OR st.category = sqlc.narg(status_category))
  AND (sqlc.narg(status)::text IS NULL OR lower(st.name) = lower(sqlc.narg(status)))
  AND (sqlc.narg(type)::text IS NULL OR lower(t.name) = lower(sqlc.narg(type)))
  AND (NOT sqlc.arg(unassigned)::bool OR i.assignee_id IS NULL)
  AND (sqlc.narg(assignee_id)::uuid IS NULL OR i.assignee_id = sqlc.narg(assignee_id))
  AND (sqlc.narg(parent_id)::uuid IS NULL OR i.parent_id = sqlc.narg(parent_id))
  AND (sqlc.narg(before)::bigint IS NULL OR i.issue_number < sqlc.narg(before))
ORDER BY i.issue_number DESC
LIMIT sqlc.arg(lim);

-- name: ResolveIssueType :one
SELECT id, hierarchy_level FROM issue_types
WHERE (id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text))
  AND (space_id IS NULL OR space_id = sqlc.arg(space_id)::uuid)
ORDER BY space_id NULLS LAST LIMIT 1;

-- name: ResolvePriority :one
SELECT id FROM priorities
WHERE (id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text))
  AND (space_id IS NULL OR space_id = sqlc.arg(space_id)::uuid)
ORDER BY space_id NULLS LAST LIMIT 1;

-- name: ResolveResolution :one
SELECT id FROM resolutions WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text) LIMIT 1;

-- The space's workflow scheme picks a workflow per issue type; without one,
-- the organization's default applies.
-- name: IssueWorkflow :one
SELECT coalesce(
  (SELECT wi.workflow_id FROM space_schemes ss
   JOIN workflow_scheme_items wi ON wi.scheme_id = ss.workflow_scheme_id
   WHERE ss.space_id = sqlc.arg(space_id)::uuid AND (wi.issue_type_id = sqlc.arg(type_id)::uuid OR wi.issue_type_id IS NULL)
   ORDER BY wi.issue_type_id NULLS LAST LIMIT 1),
  (SELECT id FROM workflows WHERE is_default))::uuid AS workflow_id;

-- name: InitialStatus :one
SELECT to_status_id::uuid FROM workflow_transitions WHERE workflow_id = $1 AND kind = 'initial';

-- name: ListTransitions :many
SELECT t.id, t.name, t.to_status_id::uuid AS to_status_id, st.name AS to_status_name, st.category AS to_status_category
FROM workflow_transitions t JOIN issue_statuses st ON st.id = t.to_status_id
WHERE t.workflow_id = sqlc.arg(workflow_id) AND t.to_status_id <> sqlc.arg(status_id)::uuid
  AND (st.space_id IS NULL OR st.space_id = sqlc.arg(space_id)::uuid)
  AND (t.kind = 'global' OR (t.kind = 'directed' AND EXISTS (
    SELECT 1 FROM workflow_transition_sources src WHERE src.transition_id = t.id AND src.from_status_id = sqlc.arg(status_id)::uuid)))
ORDER BY CASE st.category WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.name;

-- name: CreateIssue :one
INSERT INTO issues (organization_id, space_id, issue_number, title, description_md, parent_id, type_id, status_id,
  priority_id, creator_id, reporter_id, assignee_id, start_date, due_date, rank)
VALUES (app_org(), $1, $2, $3, $4, $5, $6, $7, $8, app_user(), $9, $10, $11, $12,
  app_next_rank())
RETURNING id;

-- name: UpdateIssue :execrows
UPDATE issues SET title = $2, description_md = $3, parent_id = $4, type_id = $5, priority_id = $6,
  reporter_id = $7, assignee_id = $8, start_date = $9, due_date = $10,
  version = version + 1, updated_at = now()
WHERE id = $1 AND version = sqlc.arg(expected_version) AND deleted_at IS NULL;

-- name: TransitionIssue :execrows
UPDATE issues SET status_id = $2, resolution_id = sqlc.narg(resolution_id),
  resolved_at = CASE WHEN sqlc.narg(resolution_id)::uuid IS NULL THEN NULL ELSE coalesce(resolved_at, now()) END,
  version = version + 1, updated_at = now()
WHERE id = $1 AND version = sqlc.arg(expected_version) AND deleted_at IS NULL;

-- name: DeleteIssue :execrows
UPDATE issues SET deleted_at = now(), version = version + 1, updated_at = now()
WHERE id = $1 AND deleted_at IS NULL;

-- name: ChildCount :one
SELECT count(*) FROM issues WHERE parent_id = $1 AND deleted_at IS NULL;

-- name: UserCanSeeSpace :one
SELECT app_space_visible_to(sqlc.arg(space_id), sqlc.arg(user_id))::bool;

-- name: EnsureLabel :one
INSERT INTO labels (organization_id, name) VALUES (app_org(), $1)
ON CONFLICT (organization_id, space_id, name) DO UPDATE SET name = excluded.name
RETURNING id;

-- name: ClearIssueLabels :exec
DELETE FROM issue_labels WHERE issue_id = $1;

-- name: AddIssueLabel :exec
INSERT INTO issue_labels (issue_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: CreateChangeGroup :one
INSERT INTO issue_change_groups (issue_id, actor_id) VALUES ($1, app_user()) RETURNING id;

-- name: AddChangeItem :exec
INSERT INTO issue_change_items (group_id, position, field_name, from_id, from_text, to_id, to_text)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: ListChanges :many
SELECT g.id, g.created_at, g.actor_id, u.display_name AS actor_name,
  c.field_name, c.from_id, c.from_text, c.to_id, c.to_text
FROM issue_change_groups g
JOIN issue_change_items c ON c.group_id = g.id
LEFT JOIN users u ON u.id = g.actor_id
WHERE g.issue_id = $1
ORDER BY g.created_at, g.id, c.position;

-- name: AddEvent :exec
INSERT INTO events (organization_id, space_id, type, entity_type, entity_id, actor_id, payload)
VALUES (app_org(), $1, $2, 'issue', $3, app_user(), $4);

-- ClaimIdempotencyKey inserts the key or returns the existing one; fresh is
-- true when this transaction owns it. A concurrent request with the same key
-- waits here until the first commits. Expired keys are taken over.
-- name: ClaimIdempotencyKey :one
INSERT INTO idempotency_keys (organization_id, user_id, key, request_hash)
VALUES (app_org(), app_user(), $1, $2)
ON CONFLICT (organization_id, user_id, key) DO UPDATE SET
  request_hash = CASE WHEN idempotency_keys.created_at < now() - interval '24 hours'
                      THEN excluded.request_hash ELSE idempotency_keys.request_hash END,
  resource_id = CASE WHEN idempotency_keys.created_at < now() - interval '24 hours'
                     THEN NULL ELSE idempotency_keys.resource_id END,
  created_at = CASE WHEN idempotency_keys.created_at < now() - interval '24 hours'
                    THEN now() ELSE idempotency_keys.created_at END
RETURNING request_hash, resource_id, (created_at = now())::bool AS fresh;

-- name: SetIdempotencyResource :exec
UPDATE idempotency_keys SET resource_id = $2
WHERE organization_id = app_org() AND user_id = app_user() AND key = $1;

-- AllocateIssueNumber locks the space row, so concurrent callers never share
-- a number, and a rolled-back issue releases its number.
-- name: AllocateIssueNumber :one
UPDATE spaces SET next_issue_number = next_issue_number + 1
WHERE id = $1 AND archived_at IS NULL
RETURNING key, (next_issue_number - 1)::bigint AS issue_number;

-- name: IssueProject :one
SELECT p.id AS project_id, p.name AS project_name, p.color AS project_color, p.icon AS project_icon,
  m.id AS milestone_id, m.name AS milestone_name
FROM issues i JOIN projects p ON p.id = i.project_id
LEFT JOIN milestones m ON m.id = i.milestone_id
WHERE i.id = $1;

-- name: ResolveProjectRef :one
SELECT id, name FROM projects WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text) LIMIT 1;

-- name: ResolveMilestoneRef :one
SELECT id, name FROM milestones
WHERE project_id = sqlc.arg(project_id) AND (id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text)) LIMIT 1;

-- Moves an issue and the descendants that followed it (same old project, or
-- none) into a project. Those that change project lose their milestone.
-- name: SetProjectTree :exec
WITH RECURSIVE tree AS (
  SELECT x.id FROM issues x WHERE x.id = sqlc.arg(id)
  UNION ALL
  SELECT c.id FROM issues c JOIN tree ON c.parent_id = tree.id
  WHERE c.deleted_at IS NULL AND (c.project_id IS NULL OR c.project_id IS NOT DISTINCT FROM sqlc.narg(old_project))
)
UPDATE issues SET milestone_id = CASE WHEN project_id IS NOT DISTINCT FROM sqlc.narg(project_id) THEN milestone_id END,
  project_id = sqlc.narg(project_id), updated_at = now()
WHERE id IN (SELECT id FROM tree);

-- name: SetMilestoneTree :exec
WITH RECURSIVE tree AS (
  SELECT x.id FROM issues x WHERE x.id = sqlc.arg(id)
  UNION ALL
  SELECT c.id FROM issues c JOIN tree ON c.parent_id = tree.id
  WHERE c.deleted_at IS NULL AND c.project_id = sqlc.arg(project_id)
    AND (c.milestone_id IS NULL OR c.milestone_id IS NOT DISTINCT FROM sqlc.narg(old_milestone))
)
UPDATE issues SET milestone_id = sqlc.narg(milestone_id), updated_at = now()
WHERE id IN (SELECT id FROM tree);
