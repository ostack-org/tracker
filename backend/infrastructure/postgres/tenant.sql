-- These run as app_tenant; RLS limits them to the current organization.

-- name: SetTenant :exec
SELECT set_config('app.organization_id', sqlc.arg(organization_id)::text, true),
       set_config('app.user_id', sqlc.arg(user_id)::text, true),
       set_config('app.agent', sqlc.arg(agent)::text, true);
