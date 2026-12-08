-- name: CreateUser :one
INSERT INTO users (kind, email, display_name, password_hash)
VALUES ($1, $2, $3, $4) RETURNING id;

-- name: GetLoginUser :one
SELECT id, password_hash FROM users
WHERE lower(email) = lower(sqlc.arg(email)::text) AND kind = 'human' AND deleted_at IS NULL;

-- name: GetUserProfile :one
SELECT id, email, display_name FROM users WHERE id = $1 AND deleted_at IS NULL;

-- name: CreateSession :one
INSERT INTO auth_sessions (user_id, refresh_token_hash, expires_at)
VALUES ($1, $2, $3) RETURNING id;

-- name: RotateSession :one
UPDATE auth_sessions s SET previous_token_hash = s.refresh_token_hash, refresh_token_hash = sqlc.arg(new_hash)
FROM users u
WHERE s.refresh_token_hash = sqlc.arg(old_hash) AND s.revoked_at IS NULL AND s.expires_at > now()
  AND u.id = s.user_id AND u.deleted_at IS NULL
RETURNING s.id, s.user_id;

-- name: RevokeReplayedSession :execrows
UPDATE auth_sessions SET revoked_at = now() WHERE previous_token_hash = $1 AND revoked_at IS NULL;

-- name: RevokeSession :exec
UPDATE auth_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL;

-- name: SessionActive :one
SELECT EXISTS (SELECT 1 FROM auth_sessions s JOIN users u ON u.id = s.user_id
  WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.deleted_at IS NULL);

-- name: CreateOrganization :one
INSERT INTO organizations (subdomain, name) VALUES ($1, $2) RETURNING id;

-- name: SubdomainTaken :one
SELECT EXISTS (SELECT 1 FROM organizations WHERE subdomain = $1);

-- name: AddMember :exec
INSERT INTO memberships (organization_id, user_id, role) VALUES ($1, $2, $3);

-- name: GetMembership :one
SELECT o.id AS organization_id, m.role FROM organizations o
JOIN memberships m ON m.organization_id = o.id
WHERE o.subdomain = $1 AND m.user_id = $2 AND m.is_active;

-- name: ListUserOrganizations :many
SELECT o.subdomain, o.name, m.role, g.sha256 AS logo FROM organizations o
JOIN memberships m ON m.organization_id = o.id
LEFT JOIN organization_logos g ON g.organization_id = o.id
WHERE m.user_id = $1 AND m.is_active ORDER BY o.subdomain;

-- name: CreateInvite :one
INSERT INTO organization_invites (organization_id, email, role, token_hash, invited_by_id, expires_at)
VALUES ($1, $2, $3, $4, $5, $6) RETURNING id;

-- name: GetOpenInvite :one
SELECT i.id, i.organization_id, i.email, i.role, o.subdomain FROM organization_invites i
JOIN organizations o ON o.id = i.organization_id
WHERE i.token_hash = $1 AND i.accepted_at IS NULL AND i.expires_at > now() FOR UPDATE OF i;

-- name: MarkInviteAccepted :exec
UPDATE organization_invites SET accepted_at = now() WHERE id = $1;

-- name: CreateAPIToken :one
INSERT INTO api_tokens (organization_id, user_id, name, token_hash, scopes, expires_at)
VALUES ($1, $2, $3, $4, $5, $6) RETURNING id;

-- name: UseAPIToken :one
UPDATE api_tokens t SET last_used_at = now()
FROM users u, organizations o, memberships m
WHERE t.token_hash = $1 AND t.revoked_at IS NULL AND (t.expires_at IS NULL OR t.expires_at > now())
  AND u.id = t.user_id AND u.deleted_at IS NULL AND o.id = t.organization_id
  AND m.organization_id = t.organization_id AND m.user_id = t.user_id AND m.is_active
RETURNING t.user_id, t.organization_id, o.subdomain, t.scopes;

-- name: ListAPITokens :many
SELECT t.id, t.user_id, t.name, t.scopes, t.expires_at, t.last_used_at FROM api_tokens t
JOIN users u ON u.id = t.user_id
WHERE t.organization_id = sqlc.arg(organization_id) AND t.revoked_at IS NULL
  AND (t.user_id = sqlc.arg(user_id) OR (sqlc.arg(is_admin)::bool AND u.kind = 'agent'))
ORDER BY t.name, t.id;

-- name: RevokeAPIToken :execrows
UPDATE api_tokens t SET revoked_at = now() FROM users u
WHERE t.id = sqlc.arg(id) AND t.organization_id = sqlc.arg(organization_id) AND t.revoked_at IS NULL
  AND u.id = t.user_id
  AND (t.user_id = sqlc.arg(user_id) OR (sqlc.arg(is_admin)::bool AND u.kind = 'agent'));

-- name: CreateAgent :one
INSERT INTO agents (organization_id, user_id, runtime) VALUES ($1, $2, $3) RETURNING id;

-- name: GetAgentUser :one
SELECT user_id FROM agents WHERE id = $1 AND organization_id = $2 AND is_active;

-- Runs as app_tenant; RLS limits it to the current organization.
-- name: ListMembers :many
SELECT u.id, u.kind, u.email, u.display_name, m.role, m.is_active
FROM memberships m JOIN users u ON u.id = m.user_id ORDER BY u.display_name, u.id;

-- name: LockSetup :exec
-- Serializes first-run setup, so two browsers can't both claim the install.
SELECT pg_advisory_xact_lock(hashtext('syncroom.setup'));

-- name: HasOrganization :one
SELECT EXISTS (SELECT 1 FROM organizations);

-- name: RenameOrganization :execrows
UPDATE organizations SET name = $2 WHERE id = $1;

-- name: RevokeInviteLinks :exec
UPDATE organization_invite_links SET revoked_at = now() WHERE organization_id = $1 AND revoked_at IS NULL;

-- name: CreateInviteLink :exec
INSERT INTO organization_invite_links (organization_id, role, token_hash, created_by_id, expires_at)
VALUES ($1, $2, $3, $4, $5);

-- name: GetLiveInviteLink :one
SELECT l.role, l.created_at, l.expires_at, u.id AS created_by_id, u.display_name AS created_by_name
FROM organization_invite_links l JOIN users u ON u.id = l.created_by_id
WHERE l.organization_id = $1 AND l.revoked_at IS NULL AND l.expires_at > now();

-- name: GetOpenInviteLink :one
SELECT l.organization_id, l.role, l.expires_at, o.subdomain, o.name, g.sha256 AS logo
FROM organization_invite_links l
JOIN organizations o ON o.id = l.organization_id
LEFT JOIN organization_logos g ON g.organization_id = o.id
WHERE l.token_hash = $1 AND l.revoked_at IS NULL AND l.expires_at > now();

-- name: SetLogo :exec
INSERT INTO organization_logos (organization_id, sha256, content_type, data) VALUES ($1, $2, $3, $4)
ON CONFLICT (organization_id) DO UPDATE
SET sha256 = EXCLUDED.sha256, content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now();

-- name: DeleteLogo :exec
DELETE FROM organization_logos WHERE organization_id = $1;

-- name: GetLogo :one
SELECT content_type, data FROM organization_logos WHERE sha256 = $1 LIMIT 1;
