-- Boards, their columns and filters, sprints and ranking. Boards have a home
-- space; RLS hides boards in spaces the caller cannot see.

-- name: CreateFilter :one
INSERT INTO saved_filters (organization_id, owner_id, name, request, criteria, sharing)
VALUES (app_org(), app_user(), $1, $2, $3, $4) RETURNING id;

-- name: UpdateFilterCriteria :exec
UPDATE saved_filters SET request = $2, criteria = $3 WHERE id = $1;

-- name: CreateBoard :one
INSERT INTO boards (organization_id, space_id, filter_id, name, type)
VALUES (app_org(), $1, $2, $3, $4) RETURNING id;

-- name: GetBoard :one
SELECT b.id, b.name, b.type, b.space_id, s.key AS space_key, b.filter_id, f.request, f.criteria, b.settings
FROM boards b
JOIN spaces s ON s.id = b.space_id
LEFT JOIN saved_filters f ON f.id = b.filter_id
WHERE b.id = $1;

-- name: ListBoards :many
SELECT b.id, b.name, b.type, s.key AS space_key, sp.id AS sprint_id, sp.name AS sprint_name
FROM boards b JOIN spaces s ON s.id = b.space_id
LEFT JOIN sprints sp ON sp.origin_board_id = b.id AND sp.state = 'active'
WHERE s.archived_at IS NULL AND (sqlc.narg(space_id)::uuid IS NULL OR b.space_id = sqlc.narg(space_id))
ORDER BY s.key, b.name;

-- name: RenameBoard :exec
UPDATE boards SET name = $2 WHERE id = $1;

-- name: DeleteBoard :exec
DELETE FROM boards WHERE id = $1;

-- name: DeleteColumns :exec
DELETE FROM board_columns WHERE board_id = $1;

-- name: CreateColumn :one
INSERT INTO board_columns (board_id, name, position, wip_min, wip_max) VALUES ($1, $2, $3, $4, $5) RETURNING id;

-- name: MapColumnStatus :exec
INSERT INTO board_column_statuses (board_id, column_id, status_id) VALUES ($1, $2, $3);

-- name: ListColumns :many
SELECT id, name, position, wip_min, wip_max FROM board_columns WHERE board_id = $1 ORDER BY position;

-- name: ListColumnStatuses :many
SELECT m.column_id, st.id, st.name, st.category, st.color
FROM board_column_statuses m JOIN issue_statuses st ON st.id = m.status_id
WHERE m.board_id = $1
ORDER BY CASE st.category WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, st.name;

-- Statuses a board over these spaces may show: the organization's and the
-- spaces' own, in workflow order.
-- name: BoardStatuses :many
SELECT id, name, category, color FROM issue_statuses
WHERE space_id IS NULL OR space_id = ANY(sqlc.arg(space_ids)::uuid[])
ORDER BY CASE category WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, name;

-- name: SpaceIDsByKey :many
SELECT id, key FROM spaces WHERE key = ANY(sqlc.arg(keys)::text[]);

-- name: SpaceKeysByID :many
SELECT id, key FROM spaces WHERE id = ANY(sqlc.arg(ids)::uuid[]);

-- Cards matching a board's criteria. Empty arrays match anything.
-- name: BoardCards :many
SELECT i.id, (s.key || '-' || i.issue_number)::text AS key, i.title, i.space_id,
  t.name AS type_name, t.hierarchy_level, i.status_id, st.name AS status_name, st.category AS status_category, st.color AS status_color,
  p.name AS priority_name, p.color AS priority_color, i.assignee_id, au.display_name AS assignee_name,
  i.rank::text AS rank, i.created_at, i.updated_at, i.resolved_at, i.version,
  ps.key AS parent_space_key, pi.issue_number AS parent_number, pi.title AS parent_title,
  sp.id AS sprint_id
FROM issues i
JOIN spaces s ON s.id = i.space_id
JOIN issue_types t ON t.id = i.type_id
JOIN issue_statuses st ON st.id = i.status_id
LEFT JOIN priorities p ON p.id = i.priority_id
LEFT JOIN users au ON au.id = i.assignee_id
LEFT JOIN issues pi ON pi.id = i.parent_id
LEFT JOIN spaces ps ON ps.id = pi.space_id
LEFT JOIN sprint_issues si ON si.issue_id = i.id AND si.is_current -- unique per issue
LEFT JOIN sprints sp ON sp.id = si.sprint_id AND sp.state <> 'closed'
WHERE i.deleted_at IS NULL AND s.archived_at IS NULL
  AND (cardinality(sqlc.arg(space_ids)::uuid[]) = 0 OR i.space_id = ANY(sqlc.arg(space_ids)::uuid[]))
  AND (cardinality(sqlc.arg(types)::text[]) = 0 OR lower(t.name) = ANY(sqlc.arg(types)::text[]))
  AND (cardinality(sqlc.arg(statuses)::text[]) = 0 OR lower(st.name) = ANY(sqlc.arg(statuses)::text[]))
  AND (cardinality(sqlc.arg(categories)::text[]) = 0 OR st.category = ANY(sqlc.arg(categories)::text[]))
  AND (cardinality(sqlc.arg(priorities)::text[]) = 0 OR lower(p.name) = ANY(sqlc.arg(priorities)::text[]))
  AND (NOT sqlc.arg(filter_assignee)::bool OR i.assignee_id = ANY(sqlc.arg(assignees)::uuid[])
       OR (sqlc.arg(unassigned)::bool AND i.assignee_id IS NULL))
  AND (cardinality(sqlc.arg(labels)::text[]) = 0 OR EXISTS (SELECT 1 FROM issue_labels il JOIN labels l ON l.id = il.label_id
       WHERE il.issue_id = i.id AND l.name = ANY(sqlc.arg(labels)::text[])))
  AND (sqlc.narg(text)::text IS NULL OR i.title ILIKE '%' || sqlc.narg(text) || '%'
       OR (s.key || '-' || i.issue_number) = upper(sqlc.narg(text)))
  AND t.hierarchy_level BETWEEN sqlc.arg(min_level)::int AND sqlc.arg(max_level)::int
  AND (sqlc.narg(sprint_id)::uuid IS NULL OR sp.id = sqlc.narg(sprint_id))
  AND (NOT sqlc.arg(backlog)::bool OR (sp.id IS NULL AND st.category <> 'done'))
  AND (sqlc.narg(done_since)::timestamptz IS NULL OR st.category <> 'done'
       OR coalesce(i.resolved_at, i.updated_at) >= sqlc.narg(done_since))
ORDER BY CASE WHEN sqlc.arg(recent)::bool THEN i.updated_at END DESC, i.rank, i.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: CreateSprint :one
INSERT INTO sprints (organization_id, origin_board_id, name, goal, start_at, end_at)
VALUES (app_org(), $1, $2, $3, $4, $5) RETURNING id;

-- name: CountBoardSprints :one
SELECT count(*) FROM sprints WHERE origin_board_id = $1;

-- name: GetSprint :one
SELECT id, origin_board_id, name, goal, state, start_at, end_at, activated_at, completed_at FROM sprints WHERE id = $1;

-- name: ListSprints :many
SELECT id, origin_board_id, name, goal, state, start_at, end_at, activated_at, completed_at FROM sprints
WHERE origin_board_id = $1 AND state = ANY(sqlc.arg(states)::text[])
ORDER BY CASE state WHEN 'active' THEN 0 WHEN 'future' THEN 1 ELSE 2 END, sequence;

-- name: UpdateSprint :exec
UPDATE sprints SET name = coalesce(sqlc.narg(name), name), goal = coalesce(sqlc.narg(goal), goal),
  start_at = coalesce(sqlc.narg(start_at), start_at), end_at = coalesce(sqlc.narg(end_at), end_at)
WHERE id = sqlc.arg(id);

-- name: StartSprint :exec
UPDATE sprints SET state = 'active', activated_at = now(), start_at = $2, end_at = $3 WHERE id = $1 AND state = 'future';

-- name: CloseSprint :exec
UPDATE sprints SET state = 'closed', completed_at = now() WHERE id = $1 AND state = 'active';

-- name: DeleteSprint :exec
DELETE FROM sprints WHERE id = $1 AND state = 'future';

-- Ends an issue's membership in any open sprint.
-- name: LeaveOpenSprints :exec
UPDATE sprint_issues si SET is_current = false, removed_at = now()
WHERE si.issue_id = $1 AND si.is_current;

-- name: JoinSprint :exec
INSERT INTO sprint_issues (sprint_id, issue_id, added_at) VALUES ($1, $2, now());

-- Closes a sprint's memberships, marking which were done. Returns the rest.
-- name: SettleSprint :many
UPDATE sprint_issues si SET is_current = false, completed_in_sprint = (st.category = 'done')
FROM issues i JOIN issue_statuses st ON st.id = i.status_id
WHERE si.sprint_id = $1 AND si.is_current AND i.id = si.issue_id
RETURNING si.issue_id, (st.category = 'done')::bool AS done;

-- name: SprintCounts :many
SELECT si.sprint_id, count(*) FILTER (WHERE st.category = 'done') AS done, count(*) AS total
FROM sprint_issues si JOIN issues i ON i.id = si.issue_id AND i.deleted_at IS NULL
JOIN issue_statuses st ON st.id = i.status_id
WHERE si.sprint_id = ANY(sqlc.arg(ids)::uuid[]) AND si.is_current
GROUP BY si.sprint_id;

-- name: IssueRanks :many
SELECT i.id, (s.key || '-' || i.issue_number)::text AS key, i.rank::text AS rank, i.space_id
FROM issues i JOIN spaces s ON s.id = i.space_id
WHERE i.id = ANY(sqlc.arg(ids)::uuid[]) AND i.deleted_at IS NULL;

-- The nearest visible rank before or after the given one. Hidden issues may
-- sit in between, which is harmless: they keep their own place.
-- name: RankBefore :one
SELECT coalesce((SELECT max(rank) FROM issues WHERE rank < sqlc.arg(rank)::text::numeric AND id <> ALL(sqlc.arg(exclude)::uuid[])), sqlc.arg(rank)::text::numeric - 1024)::text;

-- name: RankAfter :one
SELECT coalesce((SELECT min(rank) FROM issues WHERE rank > sqlc.arg(rank)::text::numeric AND id <> ALL(sqlc.arg(exclude)::uuid[])), sqlc.arg(rank)::text::numeric + 1024)::text;

-- name: RankTaken :one
SELECT count(*) FROM issues WHERE rank = sqlc.arg(rank)::text::numeric AND id <> ALL(sqlc.arg(exclude)::uuid[]);

-- name: SetRank :exec
UPDATE issues SET rank = sqlc.arg(rank)::text::numeric WHERE id = sqlc.arg(id);

-- name: RebalanceRanks :exec
SELECT app_rebalance_ranks();
