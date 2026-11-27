-- Forward-only. Story points pick from a scale (Fibonacci by default), which
-- each organization can switch to another scale in settings.
-- +goose Up

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION seed_story_points(org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO fields (organization_id, name, type, description, options)
  SELECT org, 'Story points', 'number', 'Relative size of the work',
    jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'name', v::text, 'value', v) ORDER BY n)
  FROM unnest(ARRAY[0, 1, 2, 3, 5, 8, 13, 21]) WITH ORDINALITY AS t(v, n)
  ON CONFLICT DO NOTHING;
END $$;
-- +goose StatementEnd

-- The seeded field gets the scale where nobody has given it options yet.
UPDATE fields f SET options = (
  SELECT jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'name', v::text, 'value', v) ORDER BY n)
  FROM unnest(ARRAY[0, 1, 2, 3, 5, 8, 13, 21]) WITH ORDINALITY AS t(v, n))
WHERE system_key IS NULL AND space_id IS NULL AND type = 'number' AND lower(name) = 'story points'
  AND options = '[]'::jsonb
  AND NOT EXISTS (SELECT 1 FROM issue_field_values v WHERE v.field_id = f.id
    AND v.value_number NOT IN (0, 1, 2, 3, 5, 8, 13, 21));
