-- Forward-only. Every organization's template has a Story points field, so
-- estimates work out of the box; organizations may rename, hide or delete it.
-- +goose Up

-- +goose StatementBegin
CREATE FUNCTION seed_story_points(org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO fields (organization_id, name, type, description)
  VALUES (org, 'Story points', 'number', 'Relative size of the work')
  ON CONFLICT DO NOTHING;
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION seed_story_points(uuid) FROM PUBLIC;

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION seed_new_organization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM seed_organization(NEW.id);
  PERFORM seed_story_points(NEW.id);
  RETURN NULL;
END $$;
-- +goose StatementEnd

SELECT seed_story_points(id) FROM organizations;
