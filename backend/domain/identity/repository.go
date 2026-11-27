package identity

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// Users stores users and their login sessions.
type Users interface {
	CreateUser(context.Context, NewUser) (uuid.UUID, error)
	// Credentials of a human user, or apperr.ErrNotFound.
	Credentials(ctx context.Context, email string) (Credentials, error)
	Profile(ctx context.Context, user uuid.UUID) (User, error)

	CreateSession(ctx context.Context, user uuid.UUID, refreshHash string, expires time.Time) (uuid.UUID, error)
	// RotateSession swaps the refresh token of the live session holding oldHash,
	// or returns apperr.ErrNotFound.
	RotateSession(ctx context.Context, oldHash, newHash string) (user, session uuid.UUID, err error)
	// RevokeReplayedSession ends the session whose previous token this was.
	RevokeReplayedSession(ctx context.Context, hash string) error
	RevokeSession(ctx context.Context, session uuid.UUID) error
	SessionActive(ctx context.Context, session, user uuid.UUID) (bool, error)
}

// Organizations stores organizations, their members, invites and agents.
type Organizations interface {
	CreateOrganization(ctx context.Context, subdomain, name string) (uuid.UUID, error)
	Organizations(ctx context.Context, user uuid.UUID) ([]Organization, error)
	AddMember(ctx context.Context, org, user uuid.UUID, role string) error
	Membership(ctx context.Context, subdomain string, user uuid.UUID) (org uuid.UUID, role string, err error)

	CreateInvite(context.Context, NewInvite) error
	// OpenInvite locks and returns an unused, unexpired invite, or apperr.ErrNotFound.
	OpenInvite(ctx context.Context, tokenHash string) (Invite, error)
	MarkInviteAccepted(ctx context.Context, invite uuid.UUID) error

	CreateAgent(ctx context.Context, org, user uuid.UUID, runtime string) (uuid.UUID, error)
	AgentUser(ctx context.Context, agent, org uuid.UUID) (uuid.UUID, error)
}

// APITokens stores API tokens by the hash of their secret.
type APITokens interface {
	CreateAPIToken(context.Context, NewAPIToken) (uuid.UUID, error)
	// UseAPIToken records a use and returns who it acts as, or apperr.ErrNotFound.
	UseAPIToken(ctx context.Context, hash string) (Principal, error)
	APITokens(ctx context.Context, m Member) ([]APIToken, error)
	// RevokeAPIToken reports whether there was a token m may revoke.
	RevokeAPIToken(ctx context.Context, m Member, token uuid.UUID) (bool, error)
}

type Repository interface {
	Users
	Organizations
	APITokens
}
