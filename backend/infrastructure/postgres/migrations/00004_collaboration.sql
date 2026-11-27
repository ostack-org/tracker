-- Forward-only. Links, comment visibility and boards' defaults.
-- +goose Up

ALTER TABLE link_types ADD UNIQUE (organization_id, name);

-- Jira's standard link types. Organizations may add their own.
-- +goose StatementBegin
CREATE FUNCTION seed_link_types() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO link_types (organization_id, name, outward, inward) VALUES
    (NEW.id, 'Blocks', 'blocks', 'is blocked by'),
    (NEW.id, 'Duplicate', 'duplicates', 'is duplicated by'),
    (NEW.id, 'Relates', 'relates to', 'relates to'),
    (NEW.id, 'Cloners', 'clones', 'is cloned by')
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION seed_link_types() FROM PUBLIC;
CREATE TRIGGER seed_link_types AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION seed_link_types();
INSERT INTO link_types (organization_id, name, outward, inward)
SELECT o.id, v.name, v.outward, v.inward FROM organizations o CROSS JOIN (VALUES
  ('Blocks', 'blocks', 'is blocked by'), ('Duplicate', 'duplicates', 'is duplicated by'),
  ('Relates', 'relates to', 'relates to'), ('Cloners', 'clones', 'is cloned by')) AS v(name, outward, inward)
ON CONFLICT DO NOTHING;

-- A link is visible only when both ends are: the tenant policy checks the
-- source; this checks the destination.
CREATE POLICY both_ends ON issue_links AS RESTRICTIVE TO app_tenant
  USING (EXISTS (SELECT 1 FROM issues i WHERE i.id = destination_issue_id));

-- A comment restricted to a space role or group is visible to that role's
-- actors or the group's members, and to its author. As in Jira, admins get
-- no bypass.
-- +goose StatementBegin
CREATE FUNCTION app_comment_visible(role uuid, grp uuid, issue uuid, author uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT author = app_user()
    OR (grp IS NOT NULL AND EXISTS (
      SELECT 1 FROM group_members WHERE group_id = grp AND user_id = app_user()))
    OR (role IS NOT NULL AND EXISTS (
      SELECT 1 FROM issues i
      JOIN space_role_actors a ON a.space_id = i.space_id AND a.role_id = role
      JOIN spaces s ON s.id = i.space_id
      LEFT JOIN group_members g ON g.group_id = a.group_id
      WHERE i.id = issue
        AND (a.user_id = app_user() OR g.user_id = app_user() OR (a.is_space_lead AND s.lead_user_id = app_user()))))
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_comment_visible(uuid, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_comment_visible(uuid, uuid, uuid, uuid) TO app_tenant;

CREATE POLICY comment_visibility ON comments AS RESTRICTIVE TO app_tenant
  USING ((visible_to_role_id IS NULL AND visible_to_group_id IS NULL)
    OR public.app_comment_visible(visible_to_role_id, visible_to_group_id, issue_id, author_id));
