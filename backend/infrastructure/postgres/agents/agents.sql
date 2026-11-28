-- Runs of a person's own coding agent: requested_by_id is the person, runtime
-- the agent. The domain's states map to the stored ones (working = running).

-- name: LatestRun :one
SELECT r.id, r.issue_id, r.runtime, r.state, r.note, r.created_at, r.seen_at, r.finished_at,
  r.requested_by_id, u.display_name AS person_name
FROM agent_runs r LEFT JOIN users u ON u.id = r.requested_by_id
WHERE r.issue_id = $1
ORDER BY r.created_at DESC, r.id DESC LIMIT 1;

-- name: ActiveRun :one
SELECT r.id, r.issue_id, r.runtime, r.state, r.note, r.created_at, r.seen_at, r.finished_at,
  r.requested_by_id, u.display_name AS person_name
FROM agent_runs r LEFT JOIN users u ON u.id = r.requested_by_id
WHERE r.issue_id = $1 AND r.state IN ('running','waiting','blocked');

-- name: ShownRuns :many
-- Each issue's latest run, while it is active or finished at most an hour ago.
-- Row-level security leaves out issues the user cannot see.
SELECT DISTINCT ON (r.issue_id) r.id, r.issue_id, r.runtime, r.state, r.note, r.created_at,
  r.seen_at, r.finished_at, r.requested_by_id, u.display_name AS person_name,
  (s.key || '-' || i.issue_number)::text AS issue_key
FROM agent_runs r
JOIN issues i ON i.id = r.issue_id
JOIN spaces s ON s.id = i.space_id
LEFT JOIN users u ON u.id = r.requested_by_id
WHERE r.state IN ('running','waiting','blocked')
   OR (r.state IN ('succeeded','failed','cancelled') AND r.finished_at > now() - interval '1 hour')
ORDER BY r.issue_id, r.created_at DESC, r.id DESC;

-- name: CreateRun :one
INSERT INTO agent_runs (organization_id, issue_id, requested_by_id, runtime, state, note,
  idempotency_key, created_at, seen_at, finished_at)
VALUES (app_org(), $1, app_user(), $2, $3, sqlc.narg(note), gen_random_uuid()::text, $4, $4,
  sqlc.narg(finished_at))
RETURNING id;

-- name: SaveRun :execrows
UPDATE agent_runs SET state = $2, note = sqlc.narg(note), seen_at = $3, finished_at = sqlc.narg(finished_at)
WHERE id = $1;

-- name: RunIssue :one
SELECT issue_id FROM agent_runs WHERE id = $1 AND issue_id IS NOT NULL;

-- name: TouchRuns :execrows
-- At most every 30 seconds, so that a busy agent doesn't wake every open page.
UPDATE agent_runs SET seen_at = now()
WHERE requested_by_id = app_user() AND runtime = $1 AND state IN ('running','waiting','blocked')
  AND seen_at < now() - interval '30 seconds';
