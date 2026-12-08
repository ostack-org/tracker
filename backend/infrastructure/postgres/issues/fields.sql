-- Custom fields, field layouts and statuses. Rows with no space_id are the
-- organization's template; a space also sees its own.

-- name: ListFields :many
SELECT id, space_id, name, type, description, options, issue_type_ids FROM fields
WHERE system_key IS NULL AND (space_id IS NULL OR space_id = sqlc.narg(space_id))
ORDER BY space_id NULLS FIRST, created_at, name;

-- The template's Story points field, which boards show on cards by default.
-- name: StoryPointsField :one
SELECT id FROM fields WHERE system_key IS NULL AND space_id IS NULL AND type = 'number' AND lower(name) = 'story points';

-- name: CreateField :one
INSERT INTO fields (organization_id, space_id, name, type, description, options, issue_type_ids)
VALUES (app_org(), $1, $2, $3, $4, $5, $6) RETURNING id;

-- name: UpdateField :execrows
UPDATE fields SET name = coalesce(sqlc.narg(name), name), options = coalesce(sqlc.narg(options), options),
  issue_type_ids = CASE WHEN sqlc.arg(set_issue_types)::bool THEN sqlc.narg(issue_type_ids)::uuid[] ELSE issue_type_ids END,
  description = CASE WHEN sqlc.narg(description)::text IS NULL THEN description ELSE nullif(sqlc.narg(description)::text, '') END
WHERE id = sqlc.arg(id) AND system_key IS NULL AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: DeleteField :execrows
DELETE FROM fields WHERE id = $1 AND system_key IS NULL AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: GetLayout :one
SELECT items FROM field_layouts WHERE space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: SetLayout :exec
INSERT INTO field_layouts (organization_id, space_id, items) VALUES (app_org(), sqlc.narg(space_id), sqlc.arg(items))
ON CONFLICT (organization_id, space_id) DO UPDATE SET items = EXCLUDED.items, updated_at = now();

-- name: DeleteLayout :exec
DELETE FROM field_layouts WHERE space_id = $1;

-- Values of fields that don't apply to the issue's type are kept but not read.
-- name: ListFieldValues :many
SELECT v.issue_id, v.field_id, f.type, v.ordinal, v.value_text, v.value_number, v.value_bool, v.value_date, v.value_user_id
FROM issue_field_values v JOIN fields f ON f.id = v.field_id JOIN issues i ON i.id = v.issue_id
WHERE v.issue_id = ANY(sqlc.arg(issue_ids)::uuid[]) AND f.system_key IS NULL
  AND (f.issue_type_ids IS NULL OR i.type_id = ANY(f.issue_type_ids))
ORDER BY v.issue_id, v.field_id, v.ordinal;

-- name: ClearRemovedOptions :exec
DELETE FROM issue_field_values v USING fields f
WHERE f.id = v.field_id AND v.field_id = sqlc.arg(field_id) AND f.type IN ('select', 'multi_select')
  AND NOT (v.value_text = ANY(sqlc.arg(keep)::text[]));

-- name: ClearOffScale :exec
DELETE FROM issue_field_values v USING fields f
WHERE f.id = v.field_id AND v.field_id = sqlc.arg(field_id) AND f.type = 'number'
  AND NOT (v.value_number = ANY(sqlc.arg(keep)::float8[]));

-- name: ClearFieldValue :exec
DELETE FROM issue_field_values WHERE issue_id = $1 AND field_id = $2;

-- name: AddFieldValue :exec
INSERT INTO issue_field_values (issue_id, field_id, ordinal, value_text, value_number, value_bool, value_date, value_user_id)
VALUES (sqlc.arg(issue_id), sqlc.arg(field_id), sqlc.arg(ordinal), sqlc.narg(value_text), sqlc.narg(value_number),
  sqlc.narg(value_bool), sqlc.narg(value_date), sqlc.narg(value_user_id));

-- name: CreateStatus :one
INSERT INTO issue_statuses (organization_id, space_id, name, description, category)
VALUES (app_org(), $1, $2, $3, $4) RETURNING id;

-- name: GetStatus :one
SELECT id, space_id, name, category FROM issue_statuses WHERE id = $1;

-- name: UpdateStatus :execrows
UPDATE issue_statuses SET name = coalesce(sqlc.narg(name), name), category = coalesce(sqlc.narg(category), category),
  color = CASE WHEN sqlc.narg(color)::text IS NULL THEN color ELSE nullif(sqlc.narg(color)::text, '') END,
  description = CASE WHEN sqlc.narg(description)::text IS NULL THEN description ELSE nullif(sqlc.narg(description)::text, '') END
WHERE id = sqlc.arg(id) AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- name: DeleteStatus :execrows
DELETE FROM issue_statuses WHERE id = $1 AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id);

-- New statuses join the default workflow, reachable from any status. Other
-- workflows take them when someone adds them.
-- name: AddStatusSteps :exec
INSERT INTO workflow_steps (workflow_id, status_id) SELECT id, $1 FROM workflows WHERE is_default ON CONFLICT DO NOTHING;

-- name: AddStatusTransitions :exec
INSERT INTO workflow_transitions (workflow_id, name, kind, to_status_id) SELECT id, $2, 'global', $1 FROM workflows WHERE is_default;

-- Renaming a status renames the open transitions named after it. Run it
-- before the status itself is renamed.
-- name: RenameStatusTransitions :exec
UPDATE workflow_transitions t SET name = sqlc.arg(name)
FROM issue_statuses st
WHERE st.id = sqlc.arg(status_id) AND t.to_status_id = st.id AND t.kind = 'global' AND lower(t.name) = lower(st.name);

-- name: IsInitialStatus :one
SELECT EXISTS (SELECT 1 FROM workflow_transitions WHERE to_status_id = $1 AND kind = 'initial')::bool;

-- name: StatusInUse :one
SELECT EXISTS (SELECT 1 FROM issues WHERE status_id = $1)::bool;

-- name: RemoveStatusSources :exec
DELETE FROM workflow_transition_sources WHERE from_status_id = $1;

-- name: RemoveStatusTransitions :exec
DELETE FROM workflow_transitions WHERE to_status_id = $1;

-- name: RemoveStatusSteps :exec
DELETE FROM workflow_steps WHERE status_id = $1;

-- A new status lands in a fitting column of each board that can show it:
-- the first for To Do, the last for Done, the second otherwise.
-- name: AddStatusToBoards :exec
INSERT INTO board_column_statuses (board_id, column_id, status_id)
SELECT DISTINCT ON (c.board_id) c.board_id, c.id, sqlc.arg(status_id)::uuid
FROM board_columns c JOIN boards b ON b.id = c.board_id
WHERE b.type IN ('kanban', 'scrum') AND (sqlc.narg(space_id)::uuid IS NULL OR b.space_id = sqlc.narg(space_id)::uuid)
ORDER BY c.board_id, CASE sqlc.arg(category)::text WHEN 'todo' THEN c.position WHEN 'done' THEN -c.position ELSE abs(c.position - 1) END
ON CONFLICT DO NOTHING;

-- name: SetBoardSettings :exec
UPDATE boards SET settings = $2 WHERE id = $1;

-- name: LabelsForIssues :many
SELECT il.issue_id, l.name FROM issue_labels il JOIN labels l ON l.id = il.label_id
WHERE il.issue_id = ANY(sqlc.arg(issue_ids)::uuid[]) ORDER BY l.name;
