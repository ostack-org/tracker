-- Forward-only. Recall finds memory and documents from questions in people's
-- own words: words are stemmed (English), titles weigh more than bodies, and a
-- question matches what shares any of its words, ranked by how much it shares.
-- +goose Up

-- The query for a question: its stemmed words without stop words, any of
-- them. Empty when nothing is left.
-- +goose StatementBegin
CREATE FUNCTION app_recall_query(question text) RETURNS tsquery
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = public, pg_temp AS $$
  SELECT coalesce(nullif(replace(plainto_tsquery('english', question)::text, ' & ', ' | '), '')::tsquery, ''::tsquery)
$$;
-- +goose StatementEnd

DROP INDEX memory_items_fts;
ALTER TABLE memory_items DROP COLUMN tsv;
ALTER TABLE memory_items ADD COLUMN tsv TSVECTOR GENERATED ALWAYS AS
  (setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body), 'B')) STORED;
CREATE INDEX memory_items_fts ON memory_items USING gin (tsv);

DROP INDEX documents_fts;
ALTER TABLE documents DROP COLUMN tsv;
ALTER TABLE documents ADD COLUMN tsv TSVECTOR GENERATED ALWAYS AS
  (setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body_md), 'B')) STORED;
CREATE INDEX documents_fts ON documents USING gin (tsv);
