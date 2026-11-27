// Package issues holds the use cases of work items and their
// configuration. Each runs in one tenant transaction, except for uploads.
package issues

import (
	"context"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Tx is what a use case works with inside one transaction.
type Tx interface {
	Issues() domain.Repository
	Spaces() spaces.Finder
}

// Store runs a function in a transaction scoped to the member's organization
// and user.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(Tx) error) error
}

type Service struct {
	store Store
	files domain.Files
}

func New(store Store, files domain.Files) *Service { return &Service{store: store, files: files} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(domain.Repository, spaces.Finder) error) error {
	return s.store.InTenant(ctx, m, func(t Tx) error { return fn(t.Issues(), t.Spaces()) })
}

// onIssue runs fn on an issue the member has at least the needed level on.
// Writing refuses archived spaces.
func (s *Service) onIssue(ctx context.Context, m identity.Member, key string, need spaces.Level, write bool,
	fn func(domain.Repository, spaces.Finder, domain.Record, spaces.Access) error) error {
	return s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		r, a, err := domain.Open(ctx, repo, sp, m, key, need, write)
		if err != nil {
			return err
		}
		return fn(repo, sp, r, a)
	})
}

// scope resolves the optional space of a configuration call. need is checked
// only when a space is given; without one, writes need an org admin.
func scope(ctx context.Context, sp spaces.Finder, m identity.Member, spaceKey string, need spaces.Level, write bool) (*uuid.UUID, error) {
	if spaceKey == "" {
		if write && !m.IsAdmin() {
			return nil, apperr.ErrForbidden
		}
		return nil, nil
	}
	a, err := spaces.Check(ctx, sp, m, spaceKey, need, write)
	if err != nil {
		return nil, err
	}
	return &a.ID, nil
}

// configure runs a configuration change on the organization's template or, as
// its administrator, on a space.
func (s *Service) configure(ctx context.Context, m identity.Member, spaceKey string, fn func(domain.Repository, *uuid.UUID) error) error {
	return s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		space, err := scope(ctx, sp, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		return fn(repo, space)
	})
}

// found turns "nothing changed" into apperr.ErrNotFound.
func found(ok bool, err error) error {
	if err == nil && !ok {
		return apperr.ErrNotFound
	}
	return err
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
