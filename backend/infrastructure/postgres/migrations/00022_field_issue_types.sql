-- Forward-only. A custom field may apply to some work item types only; NULL
-- means all of them. Story points apply to stories: epics and initiatives
-- roll up their stories, and tasks and sub-tasks are steps, not estimates.
-- Values a field holds on other types are kept but no longer read, so they
-- come back if the field is opened to that type again.
-- +goose Up

ALTER TABLE fields ADD COLUMN issue_type_ids UUID[];

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION seed_story_points(org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO fields (organization_id, name, type, description, options, issue_type_ids)
  SELECT org, 'Story points', 'number', 'Relative size of the work',
    (SELECT jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'name', v::text, 'value', v) ORDER BY n)
     FROM unnest(ARRAY[0, 1, 2, 3, 5, 8, 13, 21]) WITH ORDINALITY AS t(v, n)),
    (SELECT array_agg(id) FROM issue_types
     WHERE organization_id = org AND space_id IS NULL AND lower(name) = 'story')
  ON CONFLICT DO NOTHING;
END $$;
-- +goose StatementEnd

-- Existing organizations: the template's Story points field, where nobody has
-- limited it yet, applies to the template's Story type if there is one.
UPDATE fields f SET issue_type_ids = ARRAY[t.id]
FROM issue_types t
WHERE f.system_key IS NULL AND f.space_id IS NULL AND f.type = 'number' AND lower(f.name) = 'story points'
  AND f.issue_type_ids IS NULL
  AND t.organization_id = f.organization_id AND t.space_id IS NULL AND lower(t.name) = 'story';
