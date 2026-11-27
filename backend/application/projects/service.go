// Package projects holds the use cases of projects and initiatives. Each
// runs in one tenant transaction.
package projects

import (
	"context"

	identity "app/domain/identity"
	domain "app/domain/projects"
)

// Store runs a function in a transaction scoped to the member's organization
// and user.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(domain.Repository) error) error
}

type Service struct{ store Store }

func New(store Store) *Service { return &Service{store: store} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(domain.Repository) error) error {
	return s.store.InTenant(ctx, m, fn)
}

// write is a transaction that changes something, which guests may not.
func (s *Service) write(ctx context.Context, m identity.Member, fn func(domain.Repository) error) error {
	if err := domain.CanWrite(m); err != nil {
		return err
	}
	return s.tx(ctx, m, fn)
}
