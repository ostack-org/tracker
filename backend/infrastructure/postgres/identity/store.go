// Package identity stores identity's data.
package identity

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	identity "app/domain/identity"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

// Store works on the identity pool; listing members uses the tenant pool, so it
// goes through row-level security.
type Store struct {
	repository
	auth, tenant *pgxpool.Pool
}

func New(auth, tenant *pgxpool.Pool) *Store {
	return &Store{repository: repository{store.New(auth)}, auth: auth, tenant: tenant}
}

func (s *Store) Atomic(ctx context.Context, fn func(identity.Repository) error) error {
	return pgx.BeginFunc(ctx, s.auth, func(tx pgx.Tx) error {
		return fn(repository{s.q.WithTx(tx)})
	})
}

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(identity.Repository) error) error {
	return db.InTenant(ctx, s.auth, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		return fn(repository{q})
	})
}

func (s *Store) Members(ctx context.Context, m identity.Member) ([]identity.Account, error) {
	var out []identity.Account
	err := db.InTenant(ctx, s.tenant, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		rows, err := q.ListMembers(ctx)
		for _, r := range rows {
			out = append(out, identity.Account(r))
		}
		return err
	})
	return out, err
}
