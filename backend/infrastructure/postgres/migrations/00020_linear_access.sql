-- Forward-only. Access works like Linear's: fixed space roles whose rights are
-- set in code, no permission, notification, screen or field configuration
-- schemes. Their unused tables go, and a user or group holds one role per space.
-- +goose Up
ALTER TABLE space_schemes
  DROP COLUMN field_config_scheme_id,
  DROP COLUMN screen_scheme_id,
  DROP COLUMN permission_scheme_id,
  DROP COLUMN notification_scheme_id;
ALTER TABLE workflow_transitions DROP COLUMN screen_id;

DROP TABLE permission_grants, permission_schemes,
  notification_rules, notification_schemes,
  field_config_scheme_items, field_config_schemes,
  field_configuration_items, field_configurations,
  issue_type_screen_scheme_items, issue_type_screen_schemes,
  screen_scheme_items, screen_schemes,
  screen_fields, screen_tabs, screens;

-- Keep each user's or group's strongest role in a space.
DELETE FROM space_role_actors a USING space_roles r
WHERE r.id = a.role_id AND NOT a.is_space_lead AND EXISTS (
  SELECT 1 FROM space_role_actors b JOIN space_roles rb ON rb.id = b.role_id
  WHERE b.space_id = a.space_id AND NOT b.is_space_lead AND b.id <> a.id
    AND (b.user_id = a.user_id OR b.group_id = a.group_id)
    AND (CASE rb.name WHEN 'Administrator' THEN 3 WHEN 'Member' THEN 2 ELSE 1 END,  b.id::text)
      > (CASE r.name WHEN 'Administrator' THEN 3 WHEN 'Member' THEN 2 ELSE 1 END, a.id::text));
CREATE UNIQUE INDEX space_role_actors_user_uq ON space_role_actors (space_id, user_id)
  WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX space_role_actors_group_uq ON space_role_actors (space_id, group_id)
  WHERE group_id IS NOT NULL;

-- tenant_refs lists a table's foreign keys when created; rebuild it on the two
-- tables that lost columns.
-- +goose StatementBegin
DO $$
DECLARE
  t text; args text;
BEGIN
  FOREACH t IN ARRAY ARRAY['space_schemes', 'workflow_transitions'] LOOP
    EXECUTE format('DROP TRIGGER tenant_refs ON public.%I', t);
    SELECT string_agg(format('%L, %L', a.attname, f.relname), ', ') INTO args
    FROM pg_constraint k
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
    JOIN pg_class f ON f.oid = k.confrelid
    WHERE k.conrelid = t::regclass AND k.contype = 'f';
    IF args IS NOT NULL THEN
      EXECUTE format('CREATE TRIGGER tenant_refs AFTER INSERT OR UPDATE ON public.%I
        FOR EACH ROW EXECUTE FUNCTION public.check_tenant_refs(%s)', t, args);
    END IF;
  END LOOP;
END $$;
-- +goose StatementEnd
