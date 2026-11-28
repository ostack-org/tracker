// Package spaces stores spaces and groups.
package spaces

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(spaces.Repository) error) error {
	return db.InTenantAs(ctx, s.pool, m.OrgID, m.UserID, m.Agent, func(_ pgx.Tx, q *store.Queries) error {
		return db.MapError(fn(NewRepository(q)))
	})
}
