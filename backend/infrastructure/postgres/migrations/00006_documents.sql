-- Forward-only. Documents: markdown pages in a space, optionally in groups.
-- +goose Up

-- Whether the space shows a Documents tab. Creating a document turns it on.
ALTER TABLE spaces ADD COLUMN documents_tab BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE doc_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  position DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (space_id, id)
);
CREATE INDEX doc_groups_space_idx ON doc_groups (space_id, position);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  group_id UUID,
  title TEXT NOT NULL DEFAULT '' CHECK (char_length(title) <= 255),
  body_md TEXT NOT NULL DEFAULT '',
  position DOUBLE PRECISION NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_by UUID REFERENCES users(id),
  updated_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A group belongs to the same space; deleting it leaves its documents ungrouped.
  FOREIGN KEY (space_id, group_id) REFERENCES doc_groups (space_id, id) ON DELETE SET NULL (group_id)
);
CREATE INDEX documents_space_idx ON documents (space_id, position);

SELECT protect_tenant_table('doc_groups');
SELECT protect_tenant_table('documents');
CREATE POLICY private_space ON doc_groups AS RESTRICTIVE TO app_tenant USING (public.app_space_visible(space_id));
CREATE POLICY private_space ON documents AS RESTRICTIVE TO app_tenant USING (public.app_space_visible(space_id));
