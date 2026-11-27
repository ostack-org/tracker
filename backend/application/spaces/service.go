// Package spaces carries out the use cases of spaces and groups.
package spaces

import (
	"context"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
)

// Store runs work in a transaction scoped to a member's organization.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(spaces.Repository) error) error
}

type Service struct{ store Store }

func New(store Store) *Service { return &Service{store} }
