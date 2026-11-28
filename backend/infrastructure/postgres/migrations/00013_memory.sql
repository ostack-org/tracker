-- Forward-only. Team memory: decisions, conventions and lessons that coding
-- agents recall across sessions and people over MCP. memory_items and
-- memory_sources are in the initial migration; this adds what search, citing
-- and access need.
-- +goose Up

-- The agent that remembered it, beside the person (created_by_id), as on comments.
ALTER TABLE memory_items ADD COLUMN agent TEXT;
ALTER TABLE memory_items ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Full-text and trigram search over title and body.
ALTER TABLE memory_items ADD COLUMN tsv TSVECTOR
  GENERATED ALWAYS AS (to_tsvector('simple', title || ' ' || body)) STORED;
CREATE INDEX memory_items_fts ON memory_items USING gin (tsv);
CREATE INDEX memory_items_trgm ON memory_items USING gin ((title || ' ' || body) gin_trgm_ops);

-- A memory about an issue is hidden with the issue (issue security included).
-- Space visibility already applies through space_id, and user-scoped memory
-- through owner_only.
CREATE POLICY private_issue ON memory_items AS RESTRICTIVE TO app_tenant
  USING (issue_id IS NULL OR EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_id));
