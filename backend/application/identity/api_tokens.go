package identity

import (
	"context"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// CreateAPIToken makes a token for the caller or, for admins, for an agent.
func (s *Service) CreateAPIToken(ctx context.Context, m identity.Member, name string, scopes []string, agent *uuid.UUID, days int) (uuid.UUID, string, error) {
	if err := identity.CheckAPIToken(name, scopes, days); err != nil {
		return uuid.Nil, "", err
	}
	user := m.UserID
	if agent != nil {
		if !m.IsAdmin() {
			return uuid.Nil, "", apperr.ErrForbidden
		}
		var err error
		if user, err = s.store.AgentUser(ctx, *agent, m.OrgID); err != nil {
			return uuid.Nil, "", err
		}
	}
	token := s.secrets.APIToken()
	id, err := s.store.CreateAPIToken(ctx, identity.NewAPIToken{OrganizationID: m.OrgID, UserID: user, Name: name,
		TokenHash: s.secrets.Hash(token), Scopes: scopes, ExpiresAt: time.Now().AddDate(0, 0, days)})
	return id, token, err
}

func (s *Service) ListAPITokens(ctx context.Context, m identity.Member) ([]identity.APIToken, error) {
	return s.store.APITokens(ctx, m)
}

func (s *Service) RevokeAPIToken(ctx context.Context, m identity.Member, id uuid.UUID) error {
	found, err := s.store.RevokeAPIToken(ctx, m, id)
	if err == nil && !found {
		return apperr.ErrNotFound
	}
	return err
}
