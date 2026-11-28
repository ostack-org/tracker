// Package postgres owns migrations, connection pools and tenant transactions.
package postgres

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"io/fs"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"app/infrastructure/postgres/store"
)

//go:embed migrations/*.sql
var migrations embed.FS

// Migrate applies pending migrations. The URL must belong to the schema owner.
func Migrate(ctx context.Context, url string) error {
	conn, err := sql.Open("pgx", url)
	if err != nil {
		return err
	}
	defer conn.Close()
	dir, err := fs.Sub(migrations, "migrations")
	if err != nil {
		return err
	}
	p, err := goose.NewProvider(goose.DialectPostgres, conn, dir)
	if err != nil {
		return err
	}
	_, err = p.Up(ctx)
	return err
}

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
