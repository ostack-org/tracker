-- Forward-only. Memory may cite comments and agent runs; proposed lessons wait
-- as candidates until a person approves them; memory is consolidated in the
-- background.
-- +goose Up

-- Whether the reader can see every issue, document, comment and run a memory
-- cites. Runs as the reader, so row-level security decides. A source that was
-- deleted counts as unseen.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION app_memory_sources_visible(mem uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM memory_sources ms
    WHERE ms.memory_id = mem AND ms.source_type IN ('issue', 'document', 'comment', 'agent_run')
      AND NOT CASE ms.source_type
        WHEN 'issue' THEN EXISTS (SELECT 1 FROM issues i WHERE i.id = ms.source_id)
        WHEN 'document' THEN EXISTS (SELECT 1 FROM documents d WHERE d.id = ms.source_id)
        WHEN 'comment' THEN EXISTS (SELECT 1 FROM comments c WHERE c.id = ms.source_id AND c.deleted_at IS NULL)
        ELSE EXISTS (SELECT 1 FROM agent_runs r WHERE r.id = ms.source_id) END)
$$;
-- +goose StatementEnd

-- Background consolidation, across organizations, so it runs as the owner.
-- It only tidies: it deletes candidates nobody approved within the given
-- time, and retires an issue's older handoffs once a newer one exists. It
-- returns counts, never content.
-- +goose StatementBegin
CREATE FUNCTION app_consolidate_memory(candidate_ttl interval, OUT expired bigint, OUT retired bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM memory_items WHERE state = 'candidate' AND created_at < now() - candidate_ttl;
  GET DIAGNOSTICS expired = ROW_COUNT;
  UPDATE memory_items m SET state = 'superseded', valid_until = now(), updated_at = now()
  WHERE m.kind = 'handoff' AND m.scope = 'issue' AND m.state = 'active'
    AND EXISTS (SELECT 1 FROM memory_items n
      WHERE n.issue_id = m.issue_id AND n.kind = 'handoff' AND n.scope = 'issue' AND n.state = 'active'
        AND (n.created_at, n.id) > (m.created_at, m.id));
  GET DIAGNOSTICS retired = ROW_COUNT;
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_consolidate_memory(interval) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_consolidate_memory(interval) TO app_tenant;

CREATE INDEX memory_items_title_trgm ON memory_items USING gin (title gin_trgm_ops);

