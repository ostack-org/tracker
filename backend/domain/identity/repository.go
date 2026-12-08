package identity

import (
	"context"
	"time"

	"app/shared/uuid"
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
	SubdomainTaken(ctx context.Context, subdomain string) (bool, error)
	// RenameOrganization returns apperr.ErrNotFound when there is no such organization.
	RenameOrganization(ctx context.Context, org uuid.UUID, name string) error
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

// Installation guards an install's first-run setup.
type Installation interface {
	// LockSetup holds until the transaction ends, so only one setup runs.
	LockSetup(ctx context.Context) error
	HasOrganization(ctx context.Context) (bool, error)
}

// InviteLinks stores shareable invite links by the hash of their token.
type InviteLinks interface {
	// RevokeInviteLinks ends the organization's live link, if any.
	RevokeInviteLinks(ctx context.Context, org uuid.UUID) error
	CreateInviteLink(context.Context, NewInviteLink) error
	// LiveInviteLink returns the organization's unexpired link, or apperr.ErrNotFound.
	LiveInviteLink(ctx context.Context, org uuid.UUID) (InviteLink, error)
	// OpenInviteLink returns where a live link leads, or apperr.ErrNotFound.
	OpenInviteLink(ctx context.Context, tokenHash string) (OpenLink, error)
}

// Logos stores organizations' logos.
type Logos interface {
	SetLogo(ctx context.Context, org uuid.UUID, logo Logo) error
	DeleteLogo(ctx context.Context, org uuid.UUID) error
	// Logo returns the logo with that SHA-256, or apperr.ErrNotFound.
	Logo(ctx context.Context, sha256 string) (Logo, error)
}

type Repository interface {
	Users
	Organizations
	APITokens
	Installation
	InviteLinks
	Logos
}
