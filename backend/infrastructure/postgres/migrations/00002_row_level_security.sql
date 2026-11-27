-- Forward-only.
-- +goose Up

-- Roles are cluster-wide. Deployments give them LOGIN and a password
-- (see deploy/postgres/init-roles.sh).
-- +goose StatementBegin
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_tenant') THEN
    CREATE ROLE app_tenant NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_identity') THEN
    CREATE ROLE app_identity NOLOGIN;
  END IF;
END $$;
-- +goose StatementEnd

GRANT USAGE ON SCHEMA public TO app_tenant, app_identity;

-- Set per transaction with set_config(..., true). Unset means no rows.
CREATE FUNCTION app_org() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.organization_id', true), '')::uuid $$;
CREATE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- Foreign-key checks bypass RLS, so without this a tenant could reference
-- another tenant's rows. Runs as the caller: invisible rows do not exist.
-- +goose StatementBegin
CREATE FUNCTION check_tenant_refs() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  i int; col text; parent text; v text; old_v text; ok boolean;
BEGIN
  IF NOT row_security_active(TG_RELID) THEN
    RETURN NULL; -- migrations and referential actions run as the owner
  END IF;
  FOR i IN 0 .. TG_NARGS / 2 - 1 LOOP
    col := TG_ARGV[2 * i];
    parent := TG_ARGV[2 * i + 1];
    EXECUTE format('SELECT ($1).%I::text', col) INTO v USING NEW;
    CONTINUE WHEN v IS NULL;
    IF TG_OP = 'UPDATE' THEN
      EXECUTE format('SELECT ($1).%I::text', col) INTO old_v USING OLD;
      CONTINUE WHEN v = old_v;
    END IF;
    IF parent = 'users' THEN
      SELECT EXISTS (SELECT 1 FROM public.memberships
        WHERE organization_id = public.app_org() AND user_id = v::uuid) INTO ok;
    ELSE
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = %L)', parent, v) INTO ok;
    END IF;
    IF NOT ok THEN
      RAISE EXCEPTION '%.% references a missing or inaccessible row', TG_TABLE_NAME, col
        USING ERRCODE = 'foreign_key_violation';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
-- +goose StatementEnd

-- Later migrations call this for every new table. owner_cols lists the columns
-- that make a child row visible; pass none for tables with organization_id.
-- +goose StatementBegin
CREATE FUNCTION protect_tenant_table(tbl text, VARIADIC owner_cols text[] DEFAULT '{}') RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  cond text; args text;
BEGIN
  IF cardinality(owner_cols) = 0 THEN
    cond := 'organization_id = public.app_org()';
  ELSE
    SELECT string_agg(
      CASE WHEN a.attnotnull THEN e ELSE format('(%I.%I IS NULL OR %s)', tbl, c.col, e) END, ' AND ')
    INTO cond
    FROM unnest(owner_cols) AS c(col)
    JOIN pg_attribute a ON a.attrelid = tbl::regclass AND a.attname = c.col
    JOIN pg_constraint k ON k.conrelid = a.attrelid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum]
    CROSS JOIN LATERAL (SELECT format('EXISTS (SELECT 1 FROM public.%I p WHERE p.id = %I.%I)',
      (SELECT relname FROM pg_class WHERE oid = k.confrelid), tbl, c.col)) AS x(e);
    IF cond IS NULL OR (SELECT count(*) FROM pg_constraint k JOIN pg_attribute a
        ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
        WHERE k.conrelid = tbl::regclass AND k.contype = 'f' AND a.attname = ANY (owner_cols))
        <> cardinality(owner_cols) THEN
      RAISE EXCEPTION 'owner columns of % must be single-column foreign keys', tbl;
    END IF;
  END IF;
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  EXECUTE format('CREATE POLICY tenant ON public.%I TO app_tenant USING (%s) WITH CHECK (%s)', tbl, cond, cond);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO app_tenant', tbl);

  -- Composite keys already pin the child to the same parent.
  SELECT string_agg(format('%L, %L', a.attname, f.relname), ', ') INTO args
  FROM pg_constraint k
  JOIN pg_attribute a ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
  JOIN pg_class f ON f.oid = k.confrelid
  WHERE k.conrelid = tbl::regclass AND k.contype = 'f';
  IF args IS NOT NULL THEN
    EXECUTE format('CREATE TRIGGER tenant_refs AFTER INSERT OR UPDATE ON public.%I
      FOR EACH ROW EXECUTE FUNCTION public.check_tenant_refs(%s)', tbl, args);
  END IF;
END $$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION protect_tenant_table(text, text[]) FROM PUBLIC;

-- +goose StatementBegin
DO $$
DECLARE
  identity_tables text[] := ARRAY['organizations','users','memberships','organization_invites','auth_sessions','api_tokens'];
  t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND a.attname = 'organization_id' AND c.relname <> ALL (identity_tables)
  LOOP
    PERFORM protect_tenant_table(t);
  END LOOP;
END $$;
-- +goose StatementEnd

SELECT protect_tenant_table(t, VARIADIC cols) FROM (VALUES
  ('agent_actions', ARRAY['run_id','session_id']),
  ('attachments', ARRAY['issue_id']),
  ('board_columns', ARRAY['board_id']),
  ('board_column_statuses', ARRAY['status_id']),
  ('chat_messages', ARRAY['session_id']),
  ('chunk_embeddings', ARRAY['chunk_id']),
  ('comments', ARRAY['issue_id']),
  ('dashboard_gadgets', ARRAY['dashboard_id']),
  ('event_deliveries', ARRAY['event_id']),
  ('external_refs', ARRAY['source_id']),
  ('field_config_scheme_items', ARRAY['scheme_id']),
  ('field_configuration_items', ARRAY['config_id']),
  ('field_context_issue_types', ARRAY['context_id']),
  ('field_context_spaces', ARRAY['context_id']),
  ('field_contexts', ARRAY['field_id']),
  ('field_options', ARRAY['context_id']),
  ('group_members', ARRAY['group_id']),
  ('import_jobs', ARRAY['source_id']),
  ('import_problems', ARRAY['job_id']),
  ('issue_change_groups', ARRAY['issue_id']),
  ('issue_change_items', ARRAY['group_id']),
  ('issue_components', ARRAY['issue_id']),
  ('issue_field_values', ARRAY['issue_id']),
  ('issue_labels', ARRAY['issue_id']),
  ('issue_links', ARRAY['source_issue_id']),
  ('issue_type_scheme_items', ARRAY['scheme_id']),
  ('issue_type_screen_scheme_items', ARRAY['scheme_id']),
  ('issue_versions', ARRAY['issue_id']),
  ('memory_recalls', ARRAY['memory_id']),
  ('memory_sources', ARRAY['memory_id']),
  ('notification_rules', ARRAY['scheme_id']),
  ('permission_grants', ARRAY['scheme_id']),
  ('priority_scheme_items', ARRAY['scheme_id']),
  ('space_components', ARRAY['space_id']),
  ('space_role_actors', ARRAY['space_id']),
  ('space_schemes', ARRAY['space_id']),
  ('space_versions', ARRAY['space_id']),
  ('remote_links', ARRAY['issue_id']),
  ('screen_fields', ARRAY['tab_id']),
  ('screen_scheme_items', ARRAY['scheme_id']),
  ('screen_tabs', ARRAY['screen_id']),
  ('search_chunks', ARRAY['document_id']),
  ('security_level_grants', ARRAY['level_id']),
  ('security_levels', ARRAY['scheme_id']),
  ('sprint_issues', ARRAY['sprint_id']),
  ('votes', ARRAY['issue_id']),
  ('watches', ARRAY['issue_id']),
  ('workflow_rules', ARRAY['transition_id']),
  ('workflow_scheme_items', ARRAY['scheme_id']),
  ('workflow_steps', ARRAY['workflow_id']),
  ('workflow_transitions', ARRAY['workflow_id']),
  ('worklogs', ARRAY['issue_id'])
) AS v(t, cols);

-- Only composite keys, so the helper does not apply.
ALTER TABLE workflow_transition_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON workflow_transition_sources TO app_tenant
  USING (EXISTS (SELECT 1 FROM workflows w WHERE w.id = workflow_id))
  WITH CHECK (EXISTS (SELECT 1 FROM workflows w WHERE w.id = workflow_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON workflow_transition_sources TO app_tenant;

-- The status alone would let a row hang off another tenant's board.
DROP POLICY tenant ON board_column_statuses;
CREATE POLICY tenant ON board_column_statuses TO app_tenant
  USING (EXISTS (SELECT 1 FROM boards b WHERE b.id = board_id))
  WITH CHECK (EXISTS (SELECT 1 FROM boards b WHERE b.id = board_id));

-- Private to one user, even inside the organization.
CREATE POLICY owner_only ON chat_sessions AS RESTRICTIVE TO app_tenant USING (owner_id = app_user());
CREATE POLICY owner_only ON memory_items AS RESTRICTIVE TO app_tenant USING (user_id IS NULL OR user_id = app_user());
CREATE POLICY owner_only ON search_documents AS RESTRICTIVE TO app_tenant USING (owner_user_id IS NULL OR owner_user_id = app_user());

-- Identity. Only app_identity sees credentials or works across organizations.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant ON organizations TO app_tenant USING (id = app_org());
CREATE POLICY tenant ON memberships TO app_tenant USING (organization_id = app_org());
CREATE POLICY tenant ON users TO app_tenant USING (
  EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id AND m.organization_id = app_org()));
GRANT SELECT ON organizations, memberships TO app_tenant;
GRANT UPDATE (name, settings) ON organizations TO app_tenant;
GRANT SELECT (id, kind, email, display_name, avatar_url, timezone, claimed_by_id, created_at, deleted_at) ON users TO app_tenant;

CREATE POLICY identity ON organizations TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON users TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON memberships TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON organization_invites TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON auth_sessions TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON api_tokens TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON agents TO app_identity USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON organizations, users, memberships, organization_invites, auth_sessions, api_tokens TO app_identity;
GRANT SELECT, INSERT ON agents TO app_identity;

-- Private spaces. Runs as the owner, so policies on the tables it reads cannot
-- recurse. Outsiders still see the spaces row itself (name, key, lead).
-- Guests see only spaces they belong to, as in Jira.
-- +goose StatementBegin
CREATE FUNCTION space_visible_to(space uuid, usr uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((SELECT s.lead_user_id = usr
      OR EXISTS (SELECT 1 FROM memberships m WHERE m.organization_id = s.organization_id
                 AND m.user_id = usr AND m.is_active
                 AND (m.role IN ('owner','admin') OR (s.access <> 'private' AND m.role <> 'guest')))
      OR EXISTS (SELECT 1 FROM space_role_actors a
                 LEFT JOIN group_members g ON g.group_id = a.group_id
                 WHERE a.space_id = s.id AND usr IN (a.user_id, g.user_id))
  FROM spaces s
  WHERE s.id = space AND s.organization_id = app_org()), false)
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION space_visible_to(uuid, uuid) FROM PUBLIC;

CREATE FUNCTION app_space_visible(space uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT space_visible_to(space, app_user()) $$;
REVOKE ALL ON FUNCTION app_space_visible(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_space_visible(uuid) TO app_tenant;

-- Whether another user can see a space (to assign them work), asked only
-- about spaces the caller can see.
CREATE FUNCTION app_space_visible_to(space uuid, usr uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT space_visible_to(space, app_user()) AND space_visible_to(space, usr) $$;
REVOKE ALL ON FUNCTION app_space_visible_to(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_space_visible_to(uuid, uuid) TO app_tenant;

-- The caller's strongest role in a space: 3 Administrator, 2 Member, 1 Viewer,
-- 0 none. Runs as the caller, so it is 0 for spaces the caller cannot see.
CREATE FUNCTION app_space_role(space uuid) RETURNS int LANGUAGE sql STABLE AS $$
  SELECT coalesce(max(CASE r.name WHEN 'Administrator' THEN 3 WHEN 'Member' THEN 2 WHEN 'Viewer' THEN 1 ELSE 0 END), 0)
  FROM public.space_role_actors a
  JOIN public.space_roles r ON r.id = a.role_id
  JOIN public.spaces s ON s.id = a.space_id
  LEFT JOIN public.group_members g ON g.group_id = a.group_id
  WHERE a.space_id = space
    AND (a.user_id = app_user() OR g.user_id = app_user() OR (a.is_space_lead AND s.lead_user_id = app_user()))
$$;

-- Every table with a space_id. Rows under them (comments, columns, ...) are
-- hidden through their tenant policy, which can only see visible parents.
-- +goose StatementBegin
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND a.attname = 'space_id' AND NOT a.attisdropped
  LOOP
    EXECUTE format('CREATE POLICY private_space ON public.%I AS RESTRICTIVE TO app_tenant
      USING (space_id IS NULL OR public.app_space_visible(space_id))', t);
  END LOOP;
END $$;
-- +goose StatementEnd

-- Tables that reach a space only through another row.
CREATE POLICY private_space ON sprints AS RESTRICTIVE TO app_tenant
  USING (origin_board_id IS NULL OR EXISTS (SELECT 1 FROM boards b WHERE b.id = origin_board_id));
CREATE POLICY private_space ON issue_key_aliases AS RESTRICTIVE TO app_tenant
  USING (EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_id));

-- Outsiders may read a private space's row but never change or delete it.
-- Finer rules (only space admins edit settings) live in the service.
CREATE POLICY private_space_update ON spaces AS RESTRICTIVE FOR UPDATE TO app_tenant
  USING (public.app_space_visible(id));
CREATE POLICY private_space_delete ON spaces AS RESTRICTIVE FOR DELETE TO app_tenant
  USING (public.app_space_visible(id));

-- Idempotency keys belong to the user who sent them.
CREATE POLICY owner_only ON idempotency_keys AS RESTRICTIVE TO app_tenant
  USING (user_id = app_user()) WITH CHECK (user_id = app_user());

-- Issue security levels, as in Jira: a secured issue is visible only to its
-- level's grantees, org admins included. Custom-field grantees come with
-- custom fields and grant nothing until then.
-- +goose StatementBegin
CREATE FUNCTION app_issue_secure_visible(level uuid, space uuid, reporter uuid, assignee uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM security_level_grants g
    JOIN security_levels l ON l.id = g.level_id
    JOIN security_schemes sc ON sc.id = l.scheme_id AND sc.organization_id = app_org()
    WHERE g.level_id = level AND CASE g.grantee_type
      WHEN 'user' THEN g.grantee_id = app_user()
      WHEN 'group' THEN EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.grantee_id AND m.user_id = app_user())
      WHEN 'space_role' THEN EXISTS (SELECT 1 FROM space_role_actors a LEFT JOIN group_members m ON m.group_id = a.group_id
                                    WHERE a.space_id = space AND a.role_id = g.grantee_id AND app_user() IN (a.user_id, m.user_id))
      WHEN 'reporter' THEN reporter = app_user()
      WHEN 'assignee' THEN assignee = app_user()
      WHEN 'space_lead' THEN EXISTS (SELECT 1 FROM spaces s WHERE s.id = space AND s.lead_user_id = app_user())
      ELSE false END)
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_issue_secure_visible(uuid, uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_issue_secure_visible(uuid, uuid, uuid, uuid) TO app_tenant;

CREATE POLICY issue_security ON issues AS RESTRICTIVE TO app_tenant
  USING (security_level_id IS NULL OR public.app_issue_secure_visible(security_level_id, space_id, reporter_id, assignee_id));
