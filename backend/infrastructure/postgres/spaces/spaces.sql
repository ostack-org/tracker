-- These run as app_tenant inside db.InTenant. Outsiders see a private space's
-- row (name, key, lead) but none of its contents; the service hides the rest.
-- app_space_role is the caller's strongest role: 3 Administrator, 2 Member, 1 Viewer.

-- name: ListSpaces :many
SELECT s.id, s.key, s.name, s.description, s.space_type, s.access, s.archived_at, s.created_at,
       s.lead_user_id, u.display_name AS lead_name, app_space_visible(s.id)::bool AS visible,
       app_space_role(s.id)::int AS role_level, s.documents_tab
FROM spaces s LEFT JOIN users u ON u.id = s.lead_user_id
WHERE sqlc.arg(archived)::bool OR s.archived_at IS NULL
ORDER BY s.key;

-- name: GetSpace :one
SELECT s.id, s.key, s.name, s.description, s.space_type, s.access, s.archived_at, s.created_at,
       s.lead_user_id, u.display_name AS lead_name, app_space_visible(s.id)::bool AS visible,
       app_space_role(s.id)::int AS role_level, s.documents_tab
FROM spaces s LEFT JOIN users u ON u.id = s.lead_user_id
WHERE s.key = $1;

-- name: CreateSpace :one
INSERT INTO spaces (organization_id, key, slug, name, description, space_type, access, lead_user_id)
VALUES (app_org(), $1, $2, $3, $4, $5, $6, $7)
RETURNING id;

-- name: UpdateSpace :exec
UPDATE spaces SET
  name = coalesce(sqlc.narg(name), name),
  description = CASE WHEN sqlc.narg(description)::text IS NULL THEN description
                     ELSE nullif(sqlc.narg(description)::text, '') END,
  access = coalesce(sqlc.narg(access), access),
  lead_user_id = coalesce(sqlc.narg(lead_user_id), lead_user_id),
  key = coalesce(sqlc.narg(key), key)
WHERE id = sqlc.arg(id);

-- name: SetSpaceArchived :exec
UPDATE spaces SET archived_at = CASE WHEN sqlc.arg(archived)::bool THEN now() END WHERE id = $1;

-- name: GetRoleByName :one
SELECT id FROM space_roles
WHERE name = $1 AND (space_id IS NULL OR space_id = sqlc.arg(space_id))
ORDER BY space_id NULLS LAST LIMIT 1;

-- name: ListSpaceMembers :many
SELECT a.id, r.name AS role, a.is_space_lead, a.user_id, u.display_name AS user_name,
       a.group_id, g.name AS group_name
FROM space_role_actors a
JOIN space_roles r ON r.id = a.role_id
LEFT JOIN users u ON u.id = a.user_id
LEFT JOIN groups g ON g.id = a.group_id
WHERE a.space_id = $1
ORDER BY r.name, a.is_space_lead DESC, u.display_name, g.name, a.id;

-- name: AddSpaceMember :one
INSERT INTO space_role_actors (space_id, role_id, user_id, group_id)
VALUES ($1, $2, $3, $4)
RETURNING id;

-- name: RemoveSpaceMember :execrows
DELETE FROM space_role_actors WHERE id = $1 AND space_id = $2;

-- name: RemoveSpaceUser :execrows
DELETE FROM space_role_actors WHERE space_id = $1 AND user_id = $2;

-- name: ListGroups :many
SELECT g.id, g.name, count(m.user_id) AS members
FROM groups g LEFT JOIN group_members m ON m.group_id = g.id
GROUP BY g.id ORDER BY g.name;

-- name: CreateGroup :one
INSERT INTO groups (organization_id, name) VALUES (app_org(), $1) RETURNING id;

-- name: AddGroupMember :exec
INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: RemoveGroupMember :execrows
DELETE FROM group_members WHERE group_id = $1 AND user_id = $2;

-- name: GroupExists :one
SELECT EXISTS (SELECT 1 FROM groups WHERE id = $1);

-- Keeps every key of a space resolving after the space's key changes.
-- name: AliasSpaceIssues :exec
INSERT INTO issue_key_aliases (organization_id, key, issue_id)
SELECT app_org(), sqlc.arg(old_key)::text || '-' || issue_number, id FROM issues WHERE space_id = sqlc.arg(space_id)
ON CONFLICT (organization_id, key) DO NOTHING;

-- name: SetSpaceMemberRole :execrows
UPDATE space_role_actors SET role_id = $3
WHERE id = $1 AND space_id = $2 AND NOT is_space_lead;
