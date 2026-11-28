-- Forward-only. Coding agents working on issues for a person (Claude Code over
-- MCP, for example): their runs show a live status on the issue, what they
-- change or say is marked as theirs, and open pages hear about every change.
-- +goose Up

-- The agent client of the current request, set per transaction like app.user_id.
CREATE FUNCTION app_agent() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.agent', true), '') $$;

-- Which agent made a change or wrote a comment. The author stays the person
-- whose credentials it used.
ALTER TABLE issue_change_groups ADD COLUMN agent TEXT;
ALTER TABLE comments ADD COLUMN agent TEXT;

-- A run started by a person's own agent has no agents row: requested_by is the
-- person and runtime names the client. note says what it is doing or waiting
-- for; seen_at is its last sign of life.
ALTER TABLE agent_runs
  ALTER COLUMN agent_id DROP NOT NULL,
  ADD COLUMN runtime TEXT NOT NULL DEFAULT 'builtin' CHECK (runtime ~ '^[a-z][a-z0-9_]{0,39}$'),
  ADD COLUMN note TEXT CHECK (char_length(note) <= 280),
  ADD COLUMN seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD CONSTRAINT agent_runs_actor CHECK (agent_id IS NOT NULL OR requested_by_id IS NOT NULL),
  DROP CONSTRAINT agent_runs_state_check,
  ADD CONSTRAINT agent_runs_state_check
    CHECK (state IN ('pending','running','waiting','blocked','succeeded','failed','cancelled'));
DROP INDEX agent_runs_active_issue;
CREATE UNIQUE INDEX agent_runs_active_issue ON agent_runs (issue_id) WHERE state IN ('running','waiting','blocked');
CREATE INDEX agent_runs_issue_idx ON agent_runs (issue_id, created_at DESC);

-- Runs on issues the user cannot see stay hidden, and only the person who
-- started a run may change it.
CREATE POLICY private_space ON agent_runs AS RESTRICTIVE TO app_tenant
  USING (issue_id IS NULL OR EXISTS (SELECT 1 FROM issues i WHERE i.id = issue_id));
CREATE POLICY own_run_insert ON agent_runs AS RESTRICTIVE FOR INSERT TO app_tenant
  WITH CHECK (requested_by_id = app_user());
CREATE POLICY own_run_update ON agent_runs AS RESTRICTIVE FOR UPDATE TO app_tenant
  USING (requested_by_id = app_user()) WITH CHECK (requested_by_id = app_user());
CREATE POLICY own_run_delete ON agent_runs AS RESTRICTIVE FOR DELETE TO app_tenant
  USING (requested_by_id = app_user());

-- Live updates: every committed change to an issue, its comments or its agent
-- runs notifies 'syncroom_changes' with where it happened. The payload names
-- the issue only; listeners refetch through the API, which checks access.
-- +goose StatementBegin
CREATE FUNCTION notify_change() RETURNS trigger LANGUAGE plpgsql
  SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  issue uuid; org uuid; space uuid; issue_key text; kind text;
BEGIN
  IF TG_TABLE_NAME = 'issues' THEN
    kind := 'issue';
    IF TG_OP = 'DELETE' THEN
      issue := OLD.id; org := OLD.organization_id; space := OLD.space_id;
      SELECT s.key || '-' || OLD.issue_number INTO issue_key FROM public.spaces s WHERE s.id = OLD.space_id;
    ELSE
      issue := NEW.id; org := NEW.organization_id; space := NEW.space_id;
      SELECT s.key || '-' || NEW.issue_number INTO issue_key FROM public.spaces s WHERE s.id = NEW.space_id;
    END IF;
  ELSE
    kind := CASE TG_TABLE_NAME WHEN 'comments' THEN 'comment' ELSE 'agent' END;
    issue := CASE WHEN TG_OP = 'DELETE' THEN OLD.issue_id ELSE NEW.issue_id END;
    IF issue IS NULL THEN
      RETURN NULL;
    END IF;
    SELECT i.organization_id, i.space_id, s.key || '-' || i.issue_number INTO org, space, issue_key
    FROM public.issues i JOIN public.spaces s ON s.id = i.space_id WHERE i.id = issue;
    IF org IS NULL THEN
      RETURN NULL; -- the issue went with this statement
    END IF;
  END IF;
  PERFORM pg_notify('syncroom_changes', json_build_object(
    'org', org, 'space', space, 'issue', issue, 'key', issue_key, 'kind', kind)::text);
  RETURN NULL;
END $$;
-- +goose StatementEnd

CREATE TRIGGER notify_change AFTER INSERT OR UPDATE OR DELETE ON issues
  FOR EACH ROW EXECUTE FUNCTION notify_change();
CREATE TRIGGER notify_change AFTER INSERT OR UPDATE OR DELETE ON comments
  FOR EACH ROW EXECUTE FUNCTION notify_change();
CREATE TRIGGER notify_change AFTER INSERT OR UPDATE OR DELETE ON agent_runs
  FOR EACH ROW EXECUTE FUNCTION notify_change();
