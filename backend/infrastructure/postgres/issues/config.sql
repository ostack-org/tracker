-- Issue configuration. Rows with no space_id apply to every space; a space
-- also sees its own. Hidden spaces' rows are filtered by RLS.

-- name: ListIssueTypes :many
SELECT id, space_id, name, description, hierarchy_level FROM issue_types
WHERE space_id IS NULL OR space_id = sqlc.narg(space_id)
ORDER BY hierarchy_level DESC, space_id NULLS FIRST, name;

-- name: ListStatuses :many
SELECT id, space_id, name, description, category, color FROM issue_statuses
WHERE space_id IS NULL OR space_id = sqlc.narg(space_id)
ORDER BY CASE category WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, name;

-- name: ListPriorities :many
SELECT id, space_id, name, color, sort_order FROM priorities
WHERE space_id IS NULL OR space_id = sqlc.narg(space_id)
ORDER BY sort_order, name;

-- name: ListResolutions :many
SELECT id, name, description FROM resolutions ORDER BY sort_order, name;

-- name: CreateIssueType :one
INSERT INTO issue_types (organization_id, space_id, name, description, hierarchy_level)
VALUES (app_org(), $1, $2, $3, $4) RETURNING id;

-- name: UpdateIssueType :execrows
UPDATE issue_types SET name = coalesce(sqlc.narg(name), name),
  description = CASE WHEN sqlc.narg(description)::text IS NULL THEN description ELSE nullif(sqlc.narg(description)::text, '') END
WHERE id = sqlc.arg(id) AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: DeleteIssueType :execrows
DELETE FROM issue_types WHERE id = $1 AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: CreatePriority :one
INSERT INTO priorities (organization_id, space_id, name, color, sort_order)
VALUES (app_org(), $1, $2, $3,
  coalesce(sqlc.narg(sort_order)::int, (SELECT coalesce(max(sort_order), 0) + 1 FROM priorities)))
RETURNING id;

-- name: UpdatePriority :execrows
UPDATE priorities SET name = coalesce(sqlc.narg(name), name), color = coalesce(sqlc.narg(color), color),
  sort_order = coalesce(sqlc.narg(sort_order), sort_order)
WHERE id = sqlc.arg(id) AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: DeletePriority :execrows
DELETE FROM priorities WHERE id = $1 AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);
