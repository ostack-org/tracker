package identity

import (
	"context"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

// repository implements identity.Repository on a connection or a transaction.
type repository struct{ q *store.Queries }

func (r repository) CreateUser(ctx context.Context, u identity.NewUser) (uuid.UUID, error) {
	id, err := r.q.CreateUser(ctx, store.CreateUserParams{Kind: u.Kind, Email: u.Email, DisplayName: u.DisplayName, PasswordHash: u.PasswordHash})
	return id, db.MapError(err)
}

func (r repository) Credentials(ctx context.Context, email string) (identity.Credentials, error) {
	u, err := r.q.GetLoginUser(ctx, email)
	return identity.Credentials{UserID: u.ID, PasswordHash: u.PasswordHash}, db.NotFound(err)
}

func (r repository) Profile(ctx context.Context, user uuid.UUID) (identity.User, error) {
	u, err := r.q.GetUserProfile(ctx, user)
	return identity.User(u), db.MapError(err)
}

func (r repository) CreateSession(ctx context.Context, user uuid.UUID, refreshHash string, expires time.Time) (uuid.UUID, error) {
	return r.q.CreateSession(ctx, store.CreateSessionParams{UserID: user, RefreshTokenHash: refreshHash, ExpiresAt: expires})
}

func (r repository) RotateSession(ctx context.Context, oldHash, newHash string) (uuid.UUID, uuid.UUID, error) {
	row, err := r.q.RotateSession(ctx, store.RotateSessionParams{OldHash: oldHash, NewHash: newHash})
	return row.UserID, row.ID, db.NotFound(err)
}

func (r repository) RevokeReplayedSession(ctx context.Context, hash string) error {
	_, err := r.q.RevokeReplayedSession(ctx, &hash)
	return err
}

func (r repository) RevokeSession(ctx context.Context, session uuid.UUID) error {
	return r.q.RevokeSession(ctx, session)
}

func (r repository) SessionActive(ctx context.Context, session, user uuid.UUID) (bool, error) {
	return r.q.SessionActive(ctx, store.SessionActiveParams{ID: session, UserID: user})
}

func (r repository) CreateOrganization(ctx context.Context, subdomain, name string) (uuid.UUID, error) {
	id, err := r.q.CreateOrganization(ctx, store.CreateOrganizationParams{Subdomain: subdomain, Name: name})
	return id, db.MapError(err)
}

func (r repository) Organizations(ctx context.Context, user uuid.UUID) ([]identity.Organization, error) {
	rows, err := r.q.ListUserOrganizations(ctx, user)
	var out []identity.Organization
	for _, o := range rows {
		out = append(out, identity.Organization(o))
	}
	return out, err
}

func (r repository) AddMember(ctx context.Context, org, user uuid.UUID, role string) error {
	return db.MapError(r.q.AddMember(ctx, store.AddMemberParams{OrganizationID: org, UserID: user, Role: role}))
}

func (r repository) Membership(ctx context.Context, subdomain string, user uuid.UUID) (uuid.UUID, string, error) {
	m, err := r.q.GetMembership(ctx, store.GetMembershipParams{Subdomain: subdomain, UserID: user})
	return m.OrganizationID, m.Role, db.MapError(err)
}

func (r repository) CreateInvite(ctx context.Context, in identity.NewInvite) error {
	_, err := r.q.CreateInvite(ctx, store.CreateInviteParams(in))
	return err
}

func (r repository) OpenInvite(ctx context.Context, tokenHash string) (identity.Invite, error) {
	inv, err := r.q.GetOpenInvite(ctx, tokenHash)
	return identity.Invite(inv), db.NotFound(err)
}

func (r repository) MarkInviteAccepted(ctx context.Context, invite uuid.UUID) error {
	return r.q.MarkInviteAccepted(ctx, invite)
}

func (r repository) CreateAgent(ctx context.Context, org, user uuid.UUID, runtime string) (uuid.UUID, error) {
	return r.q.CreateAgent(ctx, store.CreateAgentParams{OrganizationID: org, UserID: user, Runtime: runtime})
}

func (r repository) AgentUser(ctx context.Context, agent, org uuid.UUID) (uuid.UUID, error) {
	user, err := r.q.GetAgentUser(ctx, store.GetAgentUserParams{ID: agent, OrganizationID: org})
	return user, db.MapError(err)
}

func (r repository) CreateAPIToken(ctx context.Context, t identity.NewAPIToken) (uuid.UUID, error) {
	return r.q.CreateAPIToken(ctx, store.CreateAPITokenParams{OrganizationID: t.OrganizationID, UserID: t.UserID, Name: t.Name,
		TokenHash: t.TokenHash, Scopes: t.Scopes, ExpiresAt: &t.ExpiresAt})
}

func (r repository) UseAPIToken(ctx context.Context, hash string) (identity.Principal, error) {
	t, err := r.q.UseAPIToken(ctx, hash)
	return identity.Principal{UserID: t.UserID, TokenOrg: t.Subdomain, Scopes: t.Scopes}, db.NotFound(err)
}

func (r repository) APITokens(ctx context.Context, m identity.Member) ([]identity.APIToken, error) {
	rows, err := r.q.ListAPITokens(ctx, store.ListAPITokensParams{OrganizationID: m.OrgID, UserID: m.UserID, IsAdmin: m.IsAdmin()})
	var out []identity.APIToken
	for _, t := range rows {
		out = append(out, identity.APIToken(t))
	}
	return out, err
}

func (r repository) RevokeAPIToken(ctx context.Context, m identity.Member, token uuid.UUID) (bool, error) {
	n, err := r.q.RevokeAPIToken(ctx, store.RevokeAPITokenParams{ID: token, OrganizationID: m.OrgID, UserID: m.UserID, IsAdmin: m.IsAdmin()})
	return n > 0, err
}
