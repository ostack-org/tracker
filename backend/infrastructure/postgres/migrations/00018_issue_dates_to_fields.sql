-- Forward-only. Work items have no built-in dates any more; teams that want
-- them add a custom date field. Dates already set move into organization-wide
-- custom fields named "Start date" and "Due date", made only where an issue
-- has one. An existing date field of that name is reused; if the name is
-- taken by a field of another type, the new one is named "... (moved)".
-- +goose Up

-- +goose StatementBegin
DO $$
DECLARE
  col text;
  label text;
  org uuid;
  fid uuid;
BEGIN
  FOR col, label IN VALUES ('start_date', 'Start date'), ('due_date', 'Due date') LOOP
    FOR org IN EXECUTE format('SELECT DISTINCT organization_id FROM issues WHERE %I IS NOT NULL', col) LOOP
      SELECT id INTO fid FROM fields
      WHERE organization_id = org AND space_id IS NULL AND system_key IS NULL
        AND lower(name) = lower(label) AND type = 'date';
      IF fid IS NULL THEN
        IF EXISTS (SELECT 1 FROM fields WHERE organization_id = org AND space_id IS NULL
                     AND system_key IS NULL AND lower(name) = lower(label)) THEN
          label := label || ' (moved)';
        END IF;
        INSERT INTO fields (organization_id, space_id, name, type)
        VALUES (org, NULL, label, 'date') RETURNING id INTO fid;
      END IF;
      EXECUTE format(
        'INSERT INTO issue_field_values (issue_id, field_id, ordinal, value_date)
         SELECT id, $1, 0, %1$I FROM issues WHERE organization_id = $2 AND %1$I IS NOT NULL
         ON CONFLICT (issue_id, field_id, ordinal) DO NOTHING', col)
      USING fid, org;
      label := regexp_replace(label, ' \(moved\)$', '');
    END LOOP;
  END LOOP;
END $$;
-- +goose StatementEnd

ALTER TABLE issues DROP COLUMN start_date, DROP COLUMN due_date;
