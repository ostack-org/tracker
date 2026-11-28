-- Forward-only. Teams define their own workflows: statuses, transitions and
-- the rules on them. A space picks a workflow per work type through its own
-- workflow scheme; types it doesn't map use the organization's default.
-- +goose Up

CREATE UNIQUE INDEX workflows_name_uq ON workflows (organization_id, space_id, lower(name)) NULLS NOT DISTINCT;

-- The workflow issues of a type in a space follow: the space's scheme entry
-- for the type, else the scheme's default, else the organization's default.
-- It reads configuration only, which every member may see.
-- +goose StatementBegin
CREATE FUNCTION app_issue_workflow(space uuid, issue_type uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(
    (SELECT wi.workflow_id FROM space_schemes ss
     JOIN workflow_scheme_items wi ON wi.scheme_id = ss.workflow_scheme_id
     JOIN spaces s ON s.id = ss.space_id AND s.organization_id = app_org()
     WHERE ss.space_id = space AND (wi.issue_type_id = issue_type OR wi.issue_type_id IS NULL)
     ORDER BY wi.issue_type_id NULLS LAST LIMIT 1),
    (SELECT id FROM workflows WHERE is_default AND organization_id = app_org()))
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_issue_workflow(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_issue_workflow(uuid, uuid) TO app_tenant;

-- Issues a workflow change would leave in a status the workflow lacks,
-- counted per status. It counts issues the caller can't see too, so a change
-- never strands them, and returns only status names and counts.
-- +goose StatementBegin
CREATE FUNCTION app_workflow_stranded(workflow uuid, keep uuid[], only_space uuid, only_type uuid)
RETURNS TABLE (status text, issues bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT st.name, count(*) FROM issues i JOIN issue_statuses st ON st.id = i.status_id
  WHERE i.organization_id = app_org() AND i.deleted_at IS NULL
    AND i.status_id <> ALL(keep)
    AND CASE WHEN only_space IS NULL THEN app_issue_workflow(i.space_id, i.type_id) = workflow
             ELSE i.space_id = only_space AND i.type_id = only_type END
  GROUP BY st.name ORDER BY st.name
$$;
-- +goose StatementEnd
REVOKE ALL ON FUNCTION app_workflow_stranded(uuid, uuid[], uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_workflow_stranded(uuid, uuid[], uuid, uuid) TO app_tenant;
