package identity

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// Registration is what a new user gives. They may hold an email invite or an
// invite link, which they accept as they register.
type Registration struct {
	Email, Password, DisplayName string
	InviteToken, LinkToken       string
}

// Register creates a user. With open registration off, it needs an invite for
// that email or a live invite link.
func (s *Service) Register(ctx context.Context, in Registration) (uuid.UUID, error) {
	email, name, err := identity.CleanRegistration(in.Email, in.Password, in.DisplayName)
	if err != nil {
		return uuid.Nil, err
	}
	password, inviteToken, linkToken := in.Password, in.InviteToken, in.LinkToken
	if !s.open && inviteToken == "" && linkToken == "" {
		return uuid.Nil, apperr.ErrForbidden
	}
	hash, err := s.passwords.Hash(password)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.store.Atomic(ctx, func(repo identity.Repository) error {
		id, err = repo.CreateUser(ctx, identity.NewUser{Kind: "human", Email: &email, DisplayName: name, PasswordHash: &hash})
		if err != nil {
			return err
		}
		if linkToken != "" {
			_, err = s.joinWithLink(ctx, repo, id, linkToken)
			return err
		}
		if inviteToken != "" {
			_, err = s.acceptInvite(ctx, repo, id, email, inviteToken)
		}
		return err
	})
	return id, err
}

func (s *Service) Login(ctx context.Context, email, password string) (identity.Tokens, error) {
	u, err := s.store.Credentials(ctx, strings.TrimSpace(email))
	if err != nil && !errors.Is(err, apperr.ErrNotFound) {
		return identity.Tokens{}, err
	}
	var hash *string
	if err == nil {
		hash = u.PasswordHash
	}
	if !s.passwords.Matches(hash, password) {
		return identity.Tokens{}, apperr.ErrUnauthorized
	}
	return s.startSession(ctx, u.UserID)
}

func (s *Service) startSession(ctx context.Context, user uuid.UUID) (identity.Tokens, error) {
	refresh := s.secrets.Random()
	session, err := s.store.CreateSession(ctx, user, s.secrets.Hash(refresh), time.Now().Add(identity.SessionTTL))
	if err != nil {
		return identity.Tokens{}, err
	}
	return s.issue(user, session, refresh)
}

// Refresh rotates the refresh token. Replaying the previous one revokes the session.
func (s *Service) Refresh(ctx context.Context, token string) (identity.Tokens, error) {
	next := s.secrets.Random()
	user, session, err := s.store.RotateSession(ctx, s.secrets.Hash(token), s.secrets.Hash(next))
	if errors.Is(err, apperr.ErrNotFound) {
		if err := s.store.RevokeReplayedSession(ctx, s.secrets.Hash(token)); err != nil {
			return identity.Tokens{}, err
		}
		return identity.Tokens{}, apperr.ErrUnauthorized
	}
	if err != nil {
		return identity.Tokens{}, err
	}
	return s.issue(user, session, next)
}

func (s *Service) Logout(ctx context.Context, p identity.Principal) error {
	return s.store.RevokeSession(ctx, p.SessionID)
}

// Authenticate accepts an access token or an API token. Both are checked against
// the database, so revocation is immediate.
func (s *Service) Authenticate(ctx context.Context, bearer string) (identity.Principal, error) {
	if strings.HasPrefix(bearer, identity.APIPrefix) {
		p, err := s.store.UseAPIToken(ctx, s.secrets.Hash(bearer))
		if errors.Is(err, apperr.ErrNotFound) {
			return identity.Principal{}, apperr.ErrUnauthorized
		}
		return p, err
	}
	user, session, err := s.access.Read(bearer)
	if err != nil {
		return identity.Principal{}, err
	}
	ok, err := s.store.SessionActive(ctx, session, user)
	if err != nil {
		return identity.Principal{}, err
	}
	if !ok {
		return identity.Principal{}, apperr.ErrUnauthorized
	}
	return identity.Principal{UserID: user, SessionID: session}, nil
}

func (s *Service) issue(user, session uuid.UUID, refresh string) (identity.Tokens, error) {
	access, expiresIn, err := s.access.Issue(user, session)
	return identity.Tokens{AccessToken: access, RefreshToken: refresh, ExpiresIn: expiresIn}, err
}
