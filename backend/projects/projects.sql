-- Progress counts work items, leaving out ones whose children are in the same
-- project (an epic is measured by its stories). Issue RLS hides private spaces.

-- name: ListProjects :many
SELECT p.id, p.name, p.summary, p.description_md, p.color, p.icon, p.status, p.priority,
  p.lead_id, lu.display_name AS lead_name, p.start_date, p.target_date, p.created_by,
  p.created_at, p.updated_at, p.completed_at,
  coalesce((SELECT u.health FROM updates u WHERE u.project_id = p.id ORDER BY u.created_at DESC LIMIT 1), '')::text AS health,
  c.total, c.started, c.done
FROM projects p
LEFT JOIN users lu ON lu.id = p.lead_id
CROSS JOIN LATERAL (
  SELECT count(*) AS total, count(*) FILTER (WHERE st.category = 'in_progress') AS started,
    count(*) FILTER (WHERE st.category = 'done') AS done
  FROM issues i JOIN issue_statuses st ON st.id = i.status_id
  WHERE i.project_id = p.id AND i.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM issues k WHERE k.parent_id = i.id AND k.project_id = p.id AND k.deleted_at IS NULL)
) c
WHERE (sqlc.narg(id)::uuid IS NULL OR p.id = sqlc.narg(id))
  AND (sqlc.narg(status)::text IS NULL OR p.status = sqlc.narg(status))
  AND (sqlc.narg(initiative_id)::uuid IS NULL OR EXISTS (
    SELECT 1 FROM project_initiatives pi WHERE pi.project_id = p.id AND pi.initiative_id = sqlc.narg(initiative_id)))
ORDER BY lower(p.name);

-- name: ResolveProject :one
SELECT id FROM projects WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text) LIMIT 1;

-- name: CreateProject :one
INSERT INTO projects (organization_id, name, summary, description_md, color, icon, status, priority,
  lead_id, start_date, target_date, created_by, completed_at)
VALUES (app_org(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, app_user(),
  CASE WHEN $6 IN ('completed','canceled') THEN now() END)
RETURNING id;

-- name: UpdateProject :execrows
UPDATE projects SET name = $2, summary = $3, description_md = $4, color = $5, icon = $6, status = $7,
  priority = $8, lead_id = $9, start_date = $10, target_date = $11, updated_at = now(),
  completed_at = CASE WHEN $7 IN ('completed','canceled') THEN coalesce(completed_at, now()) END
WHERE id = $1;

-- name: DeleteProject :execrows
DELETE FROM projects WHERE id = $1;

-- name: ProjectInitiatives :many
SELECT pi.project_id, i.id, i.name, i.color, i.icon
FROM project_initiatives pi JOIN initiatives i ON i.id = pi.initiative_id
WHERE pi.project_id = ANY(sqlc.arg(ids)::uuid[]) ORDER BY lower(i.name);

-- name: ClearProjectInitiatives :exec
DELETE FROM project_initiatives WHERE project_id = $1;

-- name: ClearInitiativeProjects :exec
DELETE FROM project_initiatives WHERE initiative_id = $1;

-- name: LinkProjectInitiative :exec
INSERT INTO project_initiatives (organization_id, project_id, initiative_id)
VALUES (app_org(), $1, $2) ON CONFLICT DO NOTHING;

-- name: ProjectMembers :many
SELECT pm.user_id, u.display_name FROM project_members pm JOIN users u ON u.id = pm.user_id
WHERE pm.project_id = $1 ORDER BY lower(u.display_name);

-- name: ClearProjectMembers :exec
DELETE FROM project_members WHERE project_id = $1;

-- name: AddProjectMember :exec
INSERT INTO project_members (organization_id, project_id, user_id) VALUES (app_org(), $1, $2) ON CONFLICT DO NOTHING;

-- name: ProjectSpaces :many
SELECT DISTINCT s.key, s.name FROM issues i JOIN spaces s ON s.id = i.space_id
WHERE i.project_id = $1 AND i.deleted_at IS NULL ORDER BY s.key;

-- name: IsMember :one
SELECT EXISTS (SELECT 1 FROM memberships WHERE organization_id = app_org() AND user_id = $1 AND is_active);

-- name: ListMilestones :many
SELECT m.id, m.project_id, m.name, m.description, m.target_date,
  count(i.id) FILTER (WHERE i.id IS NOT NULL) AS total,
  count(i.id) FILTER (WHERE st.category = 'done') AS done
FROM milestones m
LEFT JOIN issues i ON i.milestone_id = m.id AND i.project_id = m.project_id AND i.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM issues k WHERE k.parent_id = i.id AND k.milestone_id = m.id AND k.deleted_at IS NULL)
LEFT JOIN issue_statuses st ON st.id = i.status_id
WHERE m.project_id = ANY(sqlc.arg(ids)::uuid[])
GROUP BY m.id
ORDER BY m.target_date NULLS LAST, m.created_at;

-- name: CreateMilestone :one
INSERT INTO milestones (organization_id, project_id, name, description, target_date)
VALUES (app_org(), $1, $2, $3, $4) RETURNING id;

-- name: UpdateMilestone :execrows
UPDATE milestones SET name = $3, description = $4, target_date = $5 WHERE id = $1 AND project_id = $2;

-- name: GetMilestone :one
SELECT id, name, description, target_date FROM milestones WHERE id = $1 AND project_id = $2;

-- name: DeleteMilestone :execrows
DELETE FROM milestones WHERE id = $1 AND project_id = $2;

-- name: ListUpdates :many
SELECT u.id, u.health, u.body_md, u.author_id, a.display_name AS author_name, u.created_at
FROM updates u LEFT JOIN users a ON a.id = u.author_id
WHERE u.project_id IS NOT DISTINCT FROM sqlc.narg(project_id) AND u.initiative_id IS NOT DISTINCT FROM sqlc.narg(initiative_id)
ORDER BY u.created_at DESC LIMIT 100;

-- name: CreateUpdate :one
INSERT INTO updates (organization_id, project_id, initiative_id, health, body_md, author_id)
VALUES (app_org(), sqlc.narg(project_id), sqlc.narg(initiative_id), sqlc.arg(health), sqlc.arg(body_md), app_user())
RETURNING id;

-- name: GetUpdate :one
SELECT id, author_id FROM updates WHERE id = $1;

-- name: DeleteUpdate :exec
DELETE FROM updates WHERE id = $1;

-- name: ProjectItems :many
SELECT i.id, (s.key || '-' || i.issue_number)::text AS key, s.key AS space_key, i.title,
  t.name AS type_name, t.hierarchy_level, i.status_id, st.name AS status_name, st.category AS status_category,
  p.name AS priority_name, i.assignee_id, au.display_name AS assignee_name,
  i.parent_id, i.milestone_id, i.start_date, i.due_date
FROM issues i
JOIN spaces s ON s.id = i.space_id
JOIN issue_types t ON t.id = i.type_id
JOIN issue_statuses st ON st.id = i.status_id
LEFT JOIN priorities p ON p.id = i.priority_id
LEFT JOIN users au ON au.id = i.assignee_id
WHERE i.project_id = $1 AND i.deleted_at IS NULL
ORDER BY t.hierarchy_level DESC, i.rank, i.created_at;

-- name: ListInitiatives :many
SELECT n.id, n.name, n.summary, n.description_md, n.color, n.icon, n.status, n.owner_id,
  ou.display_name AS owner_name, n.target_date, n.created_by, n.created_at, n.updated_at,
  coalesce((SELECT u.health FROM updates u WHERE u.initiative_id = n.id ORDER BY u.created_at DESC LIMIT 1), '')::text AS health,
  (SELECT count(*) FROM project_initiatives pi WHERE pi.initiative_id = n.id) AS projects,
  c.total, c.started, c.done
FROM initiatives n
LEFT JOIN users ou ON ou.id = n.owner_id
CROSS JOIN LATERAL (
  SELECT count(*) AS total, count(*) FILTER (WHERE st.category = 'in_progress') AS started,
    count(*) FILTER (WHERE st.category = 'done') AS done
  FROM project_initiatives pi
  JOIN issues i ON i.project_id = pi.project_id AND i.deleted_at IS NULL
  JOIN issue_statuses st ON st.id = i.status_id
  WHERE pi.initiative_id = n.id
    AND NOT EXISTS (SELECT 1 FROM issues k WHERE k.parent_id = i.id AND k.project_id = i.project_id AND k.deleted_at IS NULL)
) c
WHERE (sqlc.narg(id)::uuid IS NULL OR n.id = sqlc.narg(id))
  AND (sqlc.narg(status)::text IS NULL OR n.status = sqlc.narg(status))
ORDER BY lower(n.name);

-- name: ResolveInitiative :one
SELECT id FROM initiatives WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text) LIMIT 1;

-- name: CreateInitiative :one
INSERT INTO initiatives (organization_id, name, summary, description_md, color, icon, status, owner_id, target_date, created_by)
VALUES (app_org(), $1, $2, $3, $4, $5, $6, $7, $8, app_user()) RETURNING id;

-- name: UpdateInitiative :execrows
UPDATE initiatives SET name = $2, summary = $3, description_md = $4, color = $5, icon = $6, status = $7,
  owner_id = $8, target_date = $9, updated_at = now()
WHERE id = $1;

-- name: DeleteInitiative :execrows
DELETE FROM initiatives WHERE id = $1;
