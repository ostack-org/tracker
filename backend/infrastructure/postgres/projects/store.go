// Package projects stores projects and initiatives.
package projects

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	identity "app/domain/identity"
	domain "app/domain/projects"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/apperr"
)

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(domain.Repository) error) error {
	return db.InTenantAs(ctx, s.pool, m.OrgID, m.UserID, m.Agent, func(_ pgx.Tx, q *store.Queries) error {
		err := fn(repository{q})
		// The only unique values here are names.
		if err != nil && strings.Contains(err.Error(), "23505") {
			return apperr.ConflictError("that name is already taken")
		}
		return db.MapError(err)
	})
}

type repository struct{ q *store.Queries }
