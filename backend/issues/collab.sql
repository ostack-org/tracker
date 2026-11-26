-- Links, comments, votes, watches, attachments and moves. RLS hides rows on
-- issues the caller cannot see.

-- name: ListLinkTypes :many
SELECT id, name, outward, inward FROM link_types ORDER BY name;

-- name: ResolveLinkType :one
SELECT id, name, outward, inward FROM link_types
WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text)
   OR lower(outward) = lower(sqlc.arg(ref)::text) OR lower(inward) = lower(sqlc.arg(ref)::text)
ORDER BY (lower(outward) = lower(sqlc.arg(ref)::text)) DESC LIMIT 1;

-- name: CreateLink :one
INSERT INTO issue_links (source_issue_id, destination_issue_id, link_type_id) VALUES ($1, $2, $3) RETURNING id;

-- name: GetLink :one
SELECT l.id, l.source_issue_id, l.destination_issue_id FROM issue_links l WHERE l.id = $1;

-- name: DeleteLink :execrows
DELETE FROM issue_links WHERE id = $1;

-- Both directions, phrased from the given issue's side.
-- name: ListLinks :many
SELECT l.id, (l.source_issue_id = sqlc.arg(issue_id))::bool AS outward, t.name AS type_name,
  CASE WHEN l.source_issue_id = sqlc.arg(issue_id) THEN t.outward ELSE t.inward END::text AS phrase,
  (s.key || '-' || o.issue_number)::text AS key, o.title, st.name AS status_name, st.category AS status_category
FROM issue_links l
JOIN link_types t ON t.id = l.link_type_id
JOIN issues o ON o.id = CASE WHEN l.source_issue_id = sqlc.arg(issue_id) THEN l.destination_issue_id ELSE l.source_issue_id END
JOIN spaces s ON s.id = o.space_id
JOIN issue_statuses st ON st.id = o.status_id
WHERE (l.source_issue_id = sqlc.arg(issue_id) OR l.destination_issue_id = sqlc.arg(issue_id)) AND o.deleted_at IS NULL
ORDER BY t.name, o.issue_number;

-- name: CreateRemoteLink :one
INSERT INTO remote_links (issue_id, global_id, title, url, relationship) VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (issue_id, global_id) DO UPDATE SET title = excluded.title, url = excluded.url, relationship = excluded.relationship
RETURNING id;

-- name: ListRemoteLinks :many
SELECT id, global_id, title, url, relationship FROM remote_links WHERE issue_id = $1 ORDER BY title;

-- name: DeleteRemoteLink :execrows
DELETE FROM remote_links WHERE id = $1 AND issue_id = $2;

-- name: CreateComment :one
INSERT INTO comments (issue_id, parent_id, author_id, body_md, visible_to_role_id, visible_to_group_id)
VALUES ($1, $2, app_user(), $3, $4, $5) RETURNING id;

-- name: ListComments :many
SELECT c.id, c.parent_id, c.author_id, u.display_name AS author_name, c.body_md, c.created_at, c.updated_at,
  r.name AS role_name, g.name AS group_name
FROM comments c
LEFT JOIN users u ON u.id = c.author_id
LEFT JOIN space_roles r ON r.id = c.visible_to_role_id
LEFT JOIN groups g ON g.id = c.visible_to_group_id
WHERE c.issue_id = $1 AND c.deleted_at IS NULL
ORDER BY c.created_at, c.id
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: GetComment :one
SELECT id, issue_id, author_id FROM comments WHERE id = $1 AND deleted_at IS NULL;

-- name: UpdateComment :execrows
UPDATE comments SET body_md = $2, updated_by_id = app_user(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL;

-- name: DeleteComment :execrows
UPDATE comments SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL;

-- name: ResolveGroup :one
SELECT id FROM groups WHERE id::text = sqlc.arg(ref)::text OR lower(name) = lower(sqlc.arg(ref)::text) LIMIT 1;

-- name: AddVote :exec
INSERT INTO votes (issue_id, user_id) VALUES ($1, app_user()) ON CONFLICT DO NOTHING;

-- name: RemoveVote :exec
DELETE FROM votes WHERE issue_id = $1 AND user_id = app_user();

-- name: AddWatch :exec
INSERT INTO watches (issue_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: RemoveWatch :exec
DELETE FROM watches WHERE issue_id = $1 AND user_id = $2;

-- name: IssueSocial :one
SELECT (SELECT count(*) FROM votes v WHERE v.issue_id = $1) AS votes,
  EXISTS (SELECT 1 FROM votes v WHERE v.issue_id = $1 AND v.user_id = app_user()) AS voted,
  (SELECT count(*) FROM watches w WHERE w.issue_id = $1) AS watchers,
  EXISTS (SELECT 1 FROM watches w WHERE w.issue_id = $1 AND w.user_id = app_user()) AS watching;

-- name: ListWatchers :many
SELECT u.id, u.display_name FROM watches w JOIN users u ON u.id = w.user_id WHERE w.issue_id = $1 ORDER BY u.display_name;

-- name: CreateAttachment :one
INSERT INTO attachments (issue_id, author_id, filename, mime_type, storage_path, size_bytes, sha256)
VALUES ($1, app_user(), $2, $3, $4, $5, $6) RETURNING id, created_at;

-- name: ListAttachments :many
SELECT a.id, a.filename, a.mime_type, a.size_bytes, a.created_at, a.author_id, u.display_name AS author_name
FROM attachments a LEFT JOIN users u ON u.id = a.author_id WHERE a.issue_id = $1 ORDER BY a.created_at, a.id;

-- name: GetAttachment :one
SELECT id, issue_id, author_id, filename, mime_type, storage_path, size_bytes FROM attachments WHERE id = $1;

-- name: DeleteAttachment :execrows
DELETE FROM attachments WHERE id = $1;

-- name: StatusInWorkflow :one
SELECT EXISTS (SELECT 1 FROM workflow_steps WHERE workflow_id = $1 AND status_id = $2)::bool;

-- name: MoveIssue :exec
UPDATE issues SET space_id = $2, issue_number = $3, status_id = $4, parent_id = $5,
  version = version + 1, updated_at = now()
WHERE id = $1;

-- name: AddIssueAlias :exec
INSERT INTO issue_key_aliases (organization_id, key, issue_id) VALUES (app_org(), $1, $2)
ON CONFLICT (organization_id, key) DO UPDATE SET issue_id = excluded.issue_id;

-- name: ListSubtaskIDs :many
SELECT i.id FROM issues i JOIN issue_types t ON t.id = i.type_id
WHERE i.parent_id = $1 AND t.hierarchy_level < 0 AND i.deleted_at IS NULL ORDER BY i.issue_number;

-- Whether the caller may restrict a comment to this role or group: only
-- holders of the role and members of the group may.
-- name: CanRestrictComment :one
SELECT coalesce(app_comment_visible(sqlc.narg(role_id), sqlc.narg(group_id), sqlc.arg(issue_id), NULL), false)::bool;
