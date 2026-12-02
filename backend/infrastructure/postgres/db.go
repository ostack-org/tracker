// Package postgres owns migrations, connection pools and tenant transactions.
package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/infrastructure/postgres/store"
	"app/shared/uuid"
)

// CheckRestricted refuses roles that would silently bypass row-level security.
func CheckRestricted(ctx context.Context, pool *pgxpool.Pool) error {
	var name string
	var unsafe bool
	err := pool.QueryRow(ctx, `SELECT current_user::text, r.rolsuper OR r.rolbypassrls OR
		EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.issues'::regclass AND pg_has_role(current_user, relowner, 'MEMBER'))
		FROM pg_roles r WHERE r.rolname = current_user`).Scan(&name, &unsafe)
	if err != nil {
		return fmt.Errorf("check database role: %w", err)
	}
	if unsafe {
		return errors.New("database role " + name + " bypasses row-level security; use app_tenant / app_identity")
	}
	return nil
}

// InTenant runs fn in a transaction scoped to one organization and user.
func InTenant(ctx context.Context, pool *pgxpool.Pool, org, user uuid.UUID, fn func(pgx.Tx, *store.Queries) error) error {
	return InTenantAs(ctx, pool, org, user, "", fn)
}

// InTenantAs is InTenant for a user's coding agent: changes and comments made in
// the transaction record the agent (app_agent()) beside the user.
func InTenantAs(ctx context.Context, pool *pgxpool.Pool, org, user uuid.UUID, agent string, fn func(pgx.Tx, *store.Queries) error) error {
	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		q := store.New(tx)
		if err := q.SetTenant(ctx, store.SetTenantParams{OrganizationID: org.String(), UserID: user.String(), Agent: agent}); err != nil {
			return err
		}
		return fn(tx, q)
	})
}
