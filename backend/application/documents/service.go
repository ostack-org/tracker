// Package documents carries out the use cases of documents.
package documents

import (
	"context"

	documents "app/domain/documents"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
)

// Tx is what a transaction gives access to.
type Tx interface {
	Spaces() spaces.Finder
	Documents() documents.Repository
}

// Store runs work in a transaction scoped to a member's organization.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(Tx) error) error
}

type Service struct{ store Store }

func New(store Store) *Service { return &Service{store} }

// in runs fn in a space the member may use that way. Writing refuses archived
// spaces.
func (s *Service) in(ctx context.Context, m identity.Member, key string, need spaces.Level, write bool, fn func(documents.Repository, spaces.Access) error) error {
	return s.store.InTenant(ctx, m, func(tx Tx) error {
		a, err := spaces.Check(ctx, tx.Spaces(), m, key, need, write)
		if err != nil {
			return err
		}
		return fn(tx.Documents(), a)
	})
}

// edit is in for changes.
func (s *Service) edit(ctx context.Context, m identity.Member, key string, fn func(documents.Repository, spaces.Access) error) error {
	return s.in(ctx, m, key, spaces.Edit, true, fn)
}
