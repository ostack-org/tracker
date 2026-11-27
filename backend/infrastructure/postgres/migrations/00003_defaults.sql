-- Forward-only. Default configuration every organization starts with.
-- +goose Up

-- Runs as the owner, so it works from app_identity, which cannot write tenant tables.
-- The service maps the three role names to permissions until permission
-- schemes arrive; organizations cannot rename them. Everything else here is
-- an ordinary starting point that organizations may change.
-- +goose StatementBegin
CREATE FUNCTION seed_organization(org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  wf uuid;
  st record;
BEGIN
  IF EXISTS (SELECT 1 FROM space_roles WHERE organization_id = org AND space_id IS NULL) THEN
    RETURN; -- already seeded
  END IF;

  INSERT INTO space_roles (organization_id, name, description) VALUES
    (org, 'Administrator', 'Manages the space: settings, access and members.'),
    (org, 'Member', 'Views, creates and edits work in the space.'),
    (org, 'Viewer', 'Views and comments on work in the space.');

  INSERT INTO issue_types (organization_id, name, description, hierarchy_level) VALUES
    (org, 'Initiative', 'A large goal made of several epics.', 2),
    (org, 'Epic', 'A large body of work broken into smaller issues.', 1),
    (org, 'Story', 'A feature, described from the user''s point of view.', 0),
    (org, 'Task', 'A piece of work to be done.', 0),
    (org, 'Bug', 'A problem that stops something working as expected.', 0),
    (org, 'Sub-task', 'A smaller piece of a larger issue.', -1);

  INSERT INTO priorities (organization_id, name, color, sort_order) VALUES
    (org, 'Highest', '#d04437', 1),
    (org, 'High', '#f15c75', 2),
    (org, 'Medium', '#f79232', 3),
    (org, 'Low', '#707070', 4),
    (org, 'Lowest', '#999999', 5);

  INSERT INTO resolutions (organization_id, name, description, sort_order) VALUES
    (org, 'Done', 'Work on this issue is complete.', 1),
    (org, 'Won''t Do', 'This issue won''t be actioned.', 2),
    (org, 'Duplicate', 'The problem is a duplicate of an existing issue.', 3),
    (org, 'Cannot Reproduce', 'The problem could not be reproduced.', 4);

  INSERT INTO issue_statuses (organization_id, name, category) VALUES
    (org, 'To Do', 'todo'), (org, 'In Progress', 'in_progress'), (org, 'Done', 'done');

  -- Simple workflow: starts in To Do; any status can move to any other.
  INSERT INTO workflows (organization_id, name, is_default) VALUES (org, 'Simple', true) RETURNING id INTO wf;
  FOR st IN SELECT id, name FROM issue_statuses WHERE organization_id = org AND space_id IS NULL LOOP
    INSERT INTO workflow_steps (workflow_id, status_id) VALUES (wf, st.id);
    INSERT INTO workflow_transitions (workflow_id, name, kind, to_status_id) VALUES (wf, st.name, 'global', st.id);
  END LOOP;
  INSERT INTO workflow_transitions (workflow_id, name, kind, to_status_id)
    SELECT wf, 'Create', 'initial', id FROM issue_statuses WHERE organization_id = org AND space_id IS NULL AND name = 'To Do';
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION seed_organization(uuid) FROM PUBLIC;

-- +goose StatementBegin
CREATE FUNCTION seed_new_organization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM seed_organization(NEW.id);
  RETURN NULL;
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION seed_new_organization() FROM PUBLIC;

CREATE TRIGGER seed AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION seed_new_organization();

SELECT seed_organization(id) FROM organizations;
