-- Forward-only. Documents join team memory: memory search finds them (read
-- live, never copied into memory), and a memory may cite a document.
-- +goose Up

ALTER TABLE documents ADD COLUMN tsv TSVECTOR
  GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || body_md)) STORED;
CREATE INDEX documents_fts ON documents USING gin (tsv);
CREATE INDEX documents_title_trgm ON documents USING gin (title gin_trgm_ops);

ALTER TABLE memory_sources DROP CONSTRAINT memory_sources_source_type_check;
ALTER TABLE memory_sources ADD CONSTRAINT memory_sources_source_type_check
  CHECK (source_type IN ('issue','document','comment','chat_message','agent_run','import','manual'));

-- Whether the reader can see every issue and document a memory cites. Runs
-- as the reader, so row-level security decides. A source that was deleted
-- counts as unseen: deleting a private document must not reveal what was
-- drawn from it.
-- +goose StatementBegin
CREATE FUNCTION app_memory_sources_visible(mem uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM memory_sources ms
    WHERE ms.memory_id = mem AND ms.source_type IN ('issue', 'document')
      AND NOT CASE ms.source_type
        WHEN 'issue' THEN EXISTS (SELECT 1 FROM issues i WHERE i.id = ms.source_id)
        ELSE EXISTS (SELECT 1 FROM documents d WHERE d.id = ms.source_id) END)
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_memory_sources_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_memory_sources_visible(uuid) TO app_tenant;
