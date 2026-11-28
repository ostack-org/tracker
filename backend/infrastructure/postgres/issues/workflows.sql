-- Workflow definitions and the schemes that pick them.

-- name: ListWorkflows :many
SELECT w.id, w.name, w.space_id, s.key AS space_key, w.is_default, w.version,
  coalesce((SELECT t.to_status_id FROM workflow_transitions t WHERE t.workflow_id = w.id AND t.kind = 'initial'),
    '00000000-0000-0000-0000-000000000000')::uuid AS initial_status
FROM workflows w LEFT JOIN spaces s ON s.id = w.space_id
WHERE (w.space_id IS NULL OR w.space_id = sqlc.narg(space_id)::uuid)
  AND (sqlc.narg(id)::uuid IS NULL OR w.id = sqlc.narg(id)::uuid)
ORDER BY w.is_default DESC, w.space_id NULLS FIRST, lower(w.name);

-- name: WorkflowOwner :one
SELECT space_id FROM workflows WHERE id = $1;

-- name: WorkflowSteps :many
SELECT ws.workflow_id, st.id, st.name, st.category, sp.key AS space_key, ws.layout
FROM workflow_steps ws JOIN issue_statuses st ON st.id = ws.status_id
LEFT JOIN spaces sp ON sp.id = st.space_id
WHERE ws.workflow_id = ANY(sqlc.arg(workflows)::uuid[])
ORDER BY CASE st.category WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, lower(st.name);

-- name: WorkflowTransitions :many
SELECT t.workflow_id, t.id, t.name, t.to_status_id::uuid AS to_status_id,
  coalesce((SELECT array_agg(src.from_status_id ORDER BY src.from_status_id) FROM workflow_transition_sources src
    WHERE src.transition_id = t.id), '{}')::uuid[] AS from_statuses
FROM workflow_transitions t
WHERE t.workflow_id = ANY(sqlc.arg(workflows)::uuid[]) AND t.kind <> 'initial' AND t.to_status_id IS NOT NULL
ORDER BY lower(t.name);

-- name: TransitionRules :many
SELECT transition_id, kind, coalesce(name, '')::text AS name, config, operator, is_supported FROM workflow_rules
WHERE transition_id = ANY(sqlc.arg(transitions)::uuid[])
ORDER BY transition_id, position;

-- name: CreateWorkflow :one
INSERT INTO workflows (organization_id, space_id, name) VALUES (app_org(), $1, $2) RETURNING id;

-- name: UpdateWorkflow :execrows
UPDATE workflows SET name = $2, version = version + 1 WHERE id = $1 AND version = sqlc.arg(expected_version);

-- name: ClearWorkflowTransitions :exec
DELETE FROM workflow_transitions WHERE workflow_id = $1;

-- name: DropWorkflowSteps :exec
DELETE FROM workflow_steps WHERE workflow_id = $1 AND status_id <> ALL(sqlc.arg(keep)::uuid[]);

-- name: AddWorkflowStep :exec
-- Without a layout a step keeps the place it had on the diagram.
INSERT INTO workflow_steps (workflow_id, status_id, layout) VALUES ($1, $2, sqlc.narg(layout)::jsonb)
ON CONFLICT (workflow_id, status_id) DO UPDATE SET layout = coalesce(EXCLUDED.layout, workflow_steps.layout);

-- name: AddWorkflowTransition :exec
INSERT INTO workflow_transitions (id, workflow_id, name, kind, to_status_id) VALUES ($1, $2, $3, $4, $5);

-- name: AddTransitionSource :exec
INSERT INTO workflow_transition_sources (workflow_id, transition_id, from_status_id) VALUES ($1, $2, $3);

-- name: AddTransitionRule :one
INSERT INTO workflow_rules (transition_id, parent_id, kind, operator, name, config, position)
VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id;

-- name: DeleteWorkflow :execrows
DELETE FROM workflows WHERE id = $1 AND NOT is_default;

-- name: UnsetDefaultWorkflow :exec
UPDATE workflows SET is_default = false WHERE is_default;

-- name: SetDefaultWorkflow :execrows
UPDATE workflows SET is_default = true WHERE id = $1 AND space_id IS NULL;

-- name: DefaultWorkflow :one
SELECT id FROM workflows WHERE is_default;

-- name: WorkflowStranded :many
SELECT status::text AS status, issues::bigint AS issues
FROM app_workflow_stranded(sqlc.arg(workflow_id)::uuid, sqlc.arg(keep)::uuid[], sqlc.narg(only_space)::uuid, sqlc.narg(only_type)::uuid);

-- name: SpaceWorkflowSchemeID :one
SELECT workflow_scheme_id::uuid FROM space_schemes WHERE space_id = $1 AND workflow_scheme_id IS NOT NULL;

-- name: WorkflowSchemeItems :many
SELECT issue_type_id, workflow_id FROM workflow_scheme_items WHERE scheme_id = $1;

-- name: CreateWorkflowScheme :one
INSERT INTO workflow_schemes (organization_id, name) VALUES (app_org(), $1) RETURNING id;

-- name: LinkWorkflowScheme :exec
INSERT INTO space_schemes (space_id, workflow_scheme_id) VALUES ($1, $2)
ON CONFLICT (space_id) DO UPDATE SET workflow_scheme_id = EXCLUDED.workflow_scheme_id;

-- name: ClearWorkflowScheme :exec
DELETE FROM workflow_scheme_items WHERE scheme_id = $1;

-- name: AddWorkflowSchemeItem :exec
INSERT INTO workflow_scheme_items (scheme_id, issue_type_id, workflow_id) VALUES ($1, $2, $3);

-- name: AssignIssue :exec
UPDATE issues SET assignee_id = sqlc.narg(assignee_id), updated_at = now() WHERE id = $1;
