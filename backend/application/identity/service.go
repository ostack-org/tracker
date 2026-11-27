// Package identity carries out identity's use cases.
package identity

import (
	"context"

	"github.com/google/uuid"

	identity "app/domain/identity"
)

// Store gives access to identity's data, alone or in a transaction.
type Store interface {
	identity.Repository
	// Atomic runs fn in one transaction.
	Atomic(ctx context.Context, fn func(identity.Repository) error) error
	// InTenant runs fn in a transaction scoped to m's organization.
	InTenant(ctx context.Context, m identity.Member, fn func(identity.Repository) error) error
	// Members of m's organization, as row-level security lets m see them.
	Members(ctx context.Context, m identity.Member) ([]identity.Account, error)
}

// Passwords hashes and checks passwords.
type Passwords interface {
	Hash(password string) (string, error)
	// Matches checks a password. With a nil hash it spends the same time and
	// reports false, so response time does not reveal whether a user exists.
	Matches(hash *string, password string) bool
}

// AccessTokens issues and reads the short-lived tokens of a session.
type AccessTokens interface {
	Issue(user, session uuid.UUID) (token string, expiresIn int, err error)
	// Read returns apperr.ErrUnauthorized for anything but a valid token.
	Read(token string) (user, session uuid.UUID, err error)
}

// Secrets makes and fingerprints opaque tokens.
type Secrets interface {
	Random() string
	APIToken() string
	Hash(token string) string
}

type Service struct {
	store     Store
	passwords Passwords
	access    AccessTokens
	secrets   Secrets
	open      bool
}

func New(store Store, passwords Passwords, access AccessTokens, secrets Secrets, allowRegistration bool) *Service {
	return &Service{store: store, passwords: passwords, access: access, secrets: secrets, open: allowRegistration}
}
