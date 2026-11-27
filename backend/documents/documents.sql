-- name: ListDocGroups :many
SELECT id, name, position FROM doc_groups WHERE space_id = $1 ORDER BY position, created_at;

-- name: ListDocuments :many
SELECT d.id, d.group_id, d.title, d.position, d.updated_at, d.updated_by, u.display_name AS updated_by_name
FROM documents d LEFT JOIN users u ON u.id = d.updated_by
WHERE d.space_id = $1 ORDER BY d.position, d.created_at;

-- name: GetDocument :one
SELECT d.id, d.space_id, d.group_id, d.title, d.body_md, d.position, d.version, d.created_at, d.updated_at,
       d.created_by, c.display_name AS created_by_name, d.updated_by, u.display_name AS updated_by_name
FROM documents d LEFT JOIN users c ON c.id = d.created_by LEFT JOIN users u ON u.id = d.updated_by
WHERE d.id = $1 AND d.space_id = $2;

-- name: CreateDocument :one
INSERT INTO documents (organization_id, space_id, group_id, title, body_md, position, created_by, updated_by)
VALUES (app_org(), sqlc.arg(space_id), sqlc.narg(group_id), sqlc.arg(title), sqlc.arg(body_md),
  (SELECT coalesce(max(position), 0) + 1024 FROM documents WHERE space_id = sqlc.arg(space_id)), app_user(), app_user())
RETURNING id;

-- name: UpdateDocument :execrows
UPDATE documents SET title = $3, body_md = $4, group_id = $5, position = $6,
  version = version + 1, updated_by = app_user(), updated_at = now()
WHERE id = $1 AND space_id = $2 AND version = sqlc.arg(expected_version);

-- name: DeleteDocument :execrows
DELETE FROM documents WHERE id = $1 AND space_id = $2;

-- name: CreateDocGroup :one
INSERT INTO doc_groups (organization_id, space_id, name, position)
VALUES (app_org(), sqlc.arg(space_id), sqlc.arg(name),
  (SELECT coalesce(max(position), 0) + 1024 FROM doc_groups WHERE space_id = sqlc.arg(space_id)))
RETURNING id, name, position;

-- name: UpdateDocGroup :execrows
UPDATE doc_groups SET name = coalesce(sqlc.narg(name), name), position = coalesce(sqlc.narg(position), position)
WHERE id = sqlc.arg(id) AND space_id = sqlc.arg(space_id);

-- name: DeleteDocGroup :execrows
DELETE FROM doc_groups WHERE id = $1 AND space_id = $2;

-- name: SetDocumentsTab :exec
UPDATE spaces SET documents_tab = $2 WHERE id = $1;
