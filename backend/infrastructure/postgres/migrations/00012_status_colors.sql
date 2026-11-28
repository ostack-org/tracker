-- Forward-only. A status may have a colour of its own, picked from the
-- theme's palette; without one it shows in its category's colour.
-- +goose Up
ALTER TABLE issue_statuses ADD COLUMN color TEXT
  CHECK (color IN ('blue','cyan','teal','green','yellow','orange','red','pink','purple','slate'));
