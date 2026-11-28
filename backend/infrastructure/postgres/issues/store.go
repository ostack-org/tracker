// Package issues stores work items and their configuration.
package issues

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	application "app/application/issues"
	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	spacespg "app/infrastructure/postgres/spaces"
	"app/infrastructure/postgres/store"
)

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(application.Tx) error) error {
	return db.InTenantAs(ctx, s.pool, m.OrgID, m.UserID, m.Agent, func(_ pgx.Tx, q *store.Queries) error {
		return db.MapError(fn(tx{q}))
	})
}

type tx struct{ q *store.Queries }

func (t tx) Spaces() spaces.Finder     { return spacespg.NewRepository(t.q) }
func (t tx) Issues() domain.Repository { return NewRepository(t.q) }

type repository struct{ q *store.Queries }

// NewRepository works on issues inside a transaction another context opened.
func NewRepository(q *store.Queries) domain.Repository { return repository{q} }
