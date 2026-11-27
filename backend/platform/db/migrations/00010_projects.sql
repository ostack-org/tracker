-- Forward-only. Projects and initiatives live at the organization level, above
-- spaces: a project gathers work items (often epics) from any space, has
-- milestones and health updates, and initiatives group projects.
-- +goose Up

CREATE TABLE initiatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  summary TEXT CHECK (char_length(summary) <= 255),
  description_md TEXT,
  color TEXT NOT NULL DEFAULT '#8b5cf6' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  icon TEXT NOT NULL DEFAULT 'target',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed')),
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  target_date DATE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX initiatives_name_idx ON initiatives (organization_id, lower(name));

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  summary TEXT CHECK (char_length(summary) <= 255),
  description_md TEXT,
  color TEXT NOT NULL DEFAULT '#3b7be0' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  icon TEXT NOT NULL DEFAULT 'box',
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('backlog','planned','in_progress','paused','completed','canceled')),
  priority SMALLINT NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 4), -- none, urgent, high, medium, low
  lead_id UUID REFERENCES users(id) ON DELETE SET NULL,
  start_date DATE,
  target_date DATE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (organization_id, id),
  CHECK (target_date IS NULL OR start_date IS NULL OR target_date >= start_date)
);
CREATE UNIQUE INDEX projects_name_idx ON projects (organization_id, lower(name));

CREATE TABLE project_initiatives (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  initiative_id UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, initiative_id)
);
CREATE INDEX project_initiatives_initiative_idx ON project_initiatives (initiative_id);

CREATE TABLE project_members (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  description TEXT CHECK (char_length(description) <= 500),
  target_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, id)
);
CREATE UNIQUE INDEX milestones_name_idx ON milestones (project_id, lower(name));

-- Health updates on a project or an initiative; the latest sets its health.
CREATE TABLE updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  initiative_id UUID REFERENCES initiatives(id) ON DELETE CASCADE,
  health TEXT NOT NULL CHECK (health IN ('on_track','at_risk','off_track')),
  body_md TEXT NOT NULL DEFAULT '' CHECK (char_length(body_md) <= 100000),
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(project_id, initiative_id) = 1)
);
CREATE INDEX updates_project_idx ON updates (project_id, created_at DESC) WHERE project_id IS NOT NULL;
CREATE INDEX updates_initiative_idx ON updates (initiative_id, created_at DESC) WHERE initiative_id IS NOT NULL;

-- A work item belongs to at most one project, and maybe one of its milestones.
ALTER TABLE issues ADD COLUMN project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  ADD COLUMN milestone_id UUID,
  ADD FOREIGN KEY (project_id, milestone_id) REFERENCES milestones (project_id, id) ON DELETE SET NULL (milestone_id);
CREATE INDEX issues_project_idx ON issues (project_id) WHERE project_id IS NOT NULL AND deleted_at IS NULL;

SELECT protect_tenant_table('initiatives');
SELECT protect_tenant_table('projects');
SELECT protect_tenant_table('project_initiatives');
SELECT protect_tenant_table('project_members');
SELECT protect_tenant_table('milestones');
SELECT protect_tenant_table('updates');

-- issues already has a tenant_refs trigger; extend it to the new column.
DROP TRIGGER tenant_refs ON issues;
-- +goose StatementBegin
DO $$
DECLARE args text;
BEGIN
  SELECT string_agg(format('%L, %L', a.attname, f.relname), ', ') INTO args
  FROM pg_constraint k
  JOIN pg_attribute a ON a.attrelid = k.conrelid AND k.conkey = ARRAY[a.attnum]
  JOIN pg_class f ON f.oid = k.confrelid
  WHERE k.conrelid = 'issues'::regclass AND k.contype = 'f';
  EXECUTE format('CREATE TRIGGER tenant_refs AFTER INSERT OR UPDATE ON public.issues
    FOR EACH ROW EXECUTE FUNCTION public.check_tenant_refs(%s)', args);
END $$;
-- +goose StatementEnd
