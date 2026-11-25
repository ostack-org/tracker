-- These run as syncroom_app; RLS limits them to the current organization.

-- name: SetTenant :exec
SELECT set_config('app.organization_id', sqlc.arg(organization_id)::text, true),
       set_config('app.user_id', sqlc.arg(user_id)::text, true);

-- name: ListMembers :many
SELECT u.id, u.kind, u.email, u.display_name, m.role, m.is_active
FROM memberships m JOIN users u ON u.id = m.user_id ORDER BY u.display_name, u.id;

-- AllocateIssueNumber locks the project row, so concurrent callers never share
-- a number, and a rolled-back issue releases its number.
-- name: AllocateIssueNumber :one
UPDATE projects SET next_issue_number = next_issue_number + 1
WHERE id = $1 AND archived_at IS NULL
RETURNING key, (next_issue_number - 1)::bigint AS issue_number;
