-- Team memory. Row-level security hides memory of spaces and issues the user
-- cannot see and other people's own memory; every read here also leaves out
-- memory citing an issue or document the user cannot see.

-- name: GetMemory :one
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id
FROM memory_items m
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.id = $1
  AND public.app_memory_sources_visible(m.id);

-- name: OpenMemories :many
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id
FROM memory_items m
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.id = ANY(@ids::uuid[]) AND m.state <> 'candidate' -- recalled only once approved
  AND public.app_memory_sources_visible(m.id);

-- name: SearchMemories :many
-- Full-text matches on any of the question's words and trigram matches,
-- ranked by how much they share, importance and recency. Memory that does not
-- decay (standing decisions) keeps its full recency weight.
WITH q AS (SELECT app_recall_query(@query::text) AS tsq)
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id,
  (ts_rank(m.tsv, q.tsq) + word_similarity(@query::text, m.title || ' ' || m.body) * 0.5
    + m.importance * 0.2
    + CASE WHEN m.decays THEN 0.2 * exp(-extract(epoch FROM now() - m.updated_at) / 7776000) ELSE 0.2 END
  )::float8 AS score
FROM memory_items m CROSS JOIN q
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.state = 'active'
  AND (m.tsv @@ q.tsq OR @query::text <% (m.title || ' ' || m.body))
  AND (sqlc.narg(space)::uuid IS NULL OR m.space_id IS NULL OR m.space_id = sqlc.narg(space)::uuid)
  AND (sqlc.narg(scope)::text IS NULL OR m.scope = sqlc.narg(scope)::text)
  AND (sqlc.narg(tier)::text IS NULL OR m.tier = sqlc.narg(tier)::text)
  AND public.app_memory_sources_visible(m.id)
ORDER BY score DESC, m.created_at DESC
LIMIT @lim;

-- name: ListMemories :many
-- Active memory, or candidates waiting for approval.
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id
FROM memory_items m
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.state = coalesce(sqlc.narg(state)::text, 'active')
  AND (@query::text = '' OR m.tsv @@ websearch_to_tsquery('english', @query::text)
    OR @query::text <% (m.title || ' ' || m.body))
  AND (sqlc.narg(space)::uuid IS NULL OR m.space_id IS NULL OR m.space_id = sqlc.narg(space)::uuid)
  AND (sqlc.narg(scope)::text IS NULL OR m.scope = sqlc.narg(scope)::text)
  AND (sqlc.narg(tier)::text IS NULL OR m.tier = sqlc.narg(tier)::text)
  AND public.app_memory_sources_visible(m.id)
ORDER BY m.created_at DESC, m.id
LIMIT @lim;

-- name: CoreMemories :many
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id
FROM memory_items m
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.state = 'active' AND m.tier = 'core'
  AND (sqlc.narg(space)::uuid IS NULL OR m.space_id IS NULL OR m.space_id = sqlc.narg(space)::uuid)
  AND public.app_memory_sources_visible(m.id)
ORDER BY m.importance DESC, m.updated_at DESC, m.id
LIMIT 200;

-- name: MemorySources :many
-- A comment or run is cited with its issue's key.
SELECT ms.memory_id, ms.source_type, ms.source_id,
  coalesce(s.key || '-' || i.issue_number, '')::text AS issue_key,
  coalesce(ds.key, '')::text AS document_space, coalesce(d.title, '')::text AS document_title
FROM memory_sources ms
LEFT JOIN comments c ON ms.source_type = 'comment' AND c.id = ms.source_id
LEFT JOIN agent_runs r ON ms.source_type = 'agent_run' AND r.id = ms.source_id
LEFT JOIN issues i ON i.id = CASE ms.source_type WHEN 'issue' THEN ms.source_id
  WHEN 'comment' THEN c.issue_id WHEN 'agent_run' THEN r.issue_id END
LEFT JOIN spaces s ON s.id = i.space_id
LEFT JOIN documents d ON ms.source_type = 'document' AND d.id = ms.source_id
LEFT JOIN spaces ds ON ds.id = d.space_id
WHERE ms.memory_id = ANY(@ids::uuid[])
ORDER BY ms.quoted_at, ms.id;

-- name: DuplicateMemory :one
-- Active memory, and for a candidate also candidates, so a lesson proposed
-- twice waits once.
SELECT id FROM memory_items
WHERE (state = 'active' OR (state = 'candidate' AND @state::text = 'candidate')) AND scope = @scope::text
  AND space_id IS NOT DISTINCT FROM sqlc.narg(space_id)::uuid
  AND issue_id IS NOT DISTINCT FROM sqlc.narg(issue_id)::uuid
  AND user_id IS NOT DISTINCT FROM (CASE WHEN @scope::text = 'user' THEN app_user() END)
  AND content_hash = @content_hash
LIMIT 1;

-- name: CreateMemory :one
-- Core memory is approved by the person who adds it.
INSERT INTO memory_items (organization_id, scope, space_id, issue_id, user_id, tier, kind, title, body,
  token_count, importance, trust, state, content_hash, supersedes_id, decays, created_by_id, approved_by_id, agent)
VALUES (app_org(), @scope::text, sqlc.narg(space_id), sqlc.narg(issue_id),
  CASE WHEN @scope::text = 'user' THEN app_user() END, @tier::text, @kind, @title, @body,
  @token_count, @importance, @trust, @state, @content_hash, sqlc.narg(supersedes_id), @decays, app_user(),
  CASE WHEN @tier::text = 'core' THEN app_user() END, app_agent())
RETURNING id;

-- name: SimilarMemories :many
-- Active memory in the same place with a title like this one.
SELECT m.id, m.scope, sp.key AS space_key, coalesce(isp.key || '-' || i.issue_number, '')::text AS issue_key,
  m.tier, m.kind, m.title, m.body, m.token_count, m.importance, m.trust, m.state, m.supersedes_id,
  m.created_by_id, u.display_name AS author_name, m.agent, m.created_at, m.updated_at, m.space_id, m.issue_id
FROM memory_items m
LEFT JOIN spaces sp ON sp.id = m.space_id
LEFT JOIN issues i ON i.id = m.issue_id
LEFT JOIN spaces isp ON isp.id = i.space_id
LEFT JOIN users u ON u.id = m.created_by_id
WHERE m.state = 'active' AND m.scope = @scope::text
  AND m.space_id IS NOT DISTINCT FROM sqlc.narg(space_id)::uuid
  AND m.issue_id IS NOT DISTINCT FROM sqlc.narg(issue_id)::uuid
  AND m.user_id IS NOT DISTINCT FROM (CASE WHEN @scope::text = 'user' THEN app_user() END)
  AND similarity(m.title, @title::text) >= 0.4
  AND public.app_memory_sources_visible(m.id)
ORDER BY similarity(m.title, @title::text) DESC, m.id
LIMIT 10;

-- name: ApproveMemory :execrows
UPDATE memory_items SET state = 'active', approved_by_id = app_user(), updated_at = now()
WHERE id = $1 AND state = 'candidate';

-- name: ConsolidateMemory :one
-- Runs outside any tenant: the function tidies every organization and
-- returns counts only.
SELECT expired::bigint, retired::bigint
FROM app_consolidate_memory(make_interval(secs => @seconds::float8));

-- name: AddMemorySource :exec
INSERT INTO memory_sources (memory_id, source_type, source_id) VALUES ($1, $2, sqlc.narg(source_id));

-- name: SaveMemory :execrows
-- Promoting to core records who approved it.
UPDATE memory_items SET title = @title, body = @body, kind = @kind, tier = @tier::text,
  importance = @importance, token_count = @token_count, content_hash = @content_hash, decays = @decays,
  approved_by_id = CASE WHEN @tier::text = 'core' AND tier <> 'core' THEN app_user() ELSE approved_by_id END,
  updated_at = now()
WHERE id = @id;

-- name: SupersedeMemory :execrows
UPDATE memory_items SET state = 'superseded', valid_until = now(), updated_at = now()
WHERE id = $1 AND state = 'active';

-- name: DeleteMemory :execrows
DELETE FROM memory_items WHERE id = $1;
