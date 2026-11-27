-- Forward-only. Settings: custom fields, what a work item shows, and statuses
-- that organizations and spaces manage themselves.
-- +goose Up

-- Choices for select fields, as [{"id": "...", "name": "...", "color": "#RRGGBB"}].
-- Values store the choice id, so renaming a choice keeps existing values.
ALTER TABLE fields ADD COLUMN options JSONB NOT NULL DEFAULT '[]';
ALTER TABLE fields ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
-- Custom field names are unique where they apply.
CREATE UNIQUE INDEX fields_custom_name_uq ON fields (organization_id, space_id, lower(name)) NULLS NOT DISTINCT WHERE system_key IS NULL;

-- Which fields a work item shows, and in what order:
-- [{"key": "priority" | "<field id>", "hidden": false}]. The row without a
-- space is the organization's template; a space's row overrides it, and
-- fields added to the template later still appear there.
CREATE TABLE field_layouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  space_id UUID REFERENCES spaces(id) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (organization_id, space_id)
);
SELECT protect_tenant_table('field_layouts');
CREATE POLICY private_space ON field_layouts AS RESTRICTIVE TO app_tenant
  USING (space_id IS NULL OR public.app_space_visible(space_id));
