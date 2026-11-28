// Package boards stores boards, sprints and ranks.
package boards

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	application "app/application/boards"
	domain "app/domain/boards"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	issuespg "app/infrastructure/postgres/issues"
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
func (t tx) Issues() domain.Issues     { return issuespg.NewRepository(t.q) }
func (t tx) Boards() domain.Repository { return repository(t) }

type repository struct{ q *store.Queries }
