package identity

import (
	"context"
	"errors"
	"strings"
	"time"

	identity "app/domain/identity"
	"app/shared/apperr"
	"app/shared/uuid"
)

// SetupNeeded reports whether the install still waits for its first-run
// setup, which is so until it has an organization. An install with open
// sign-up never does: nobody claims it, everyone signs up.
func (s *Service) SetupNeeded(ctx context.Context) (bool, error) {
	if s.open {
		return false, nil
	}
	has, err := s.store.HasOrganization(ctx)
	return !has, err
}

// SignupOpen reports whether anyone may sign up and make an organization.
func (s *Service) SignupOpen() bool { return s.open }

// Setup is what someone starting out gives: their account and the
// organization. Without a subdomain, one is derived from the name.
type Setup struct {
	Email, Password, DisplayName string
	Organization, Subdomain      string
}

// SetUp creates the first user, the organization they own and their session,
// and returns the session's tokens with the organization's subdomain. Once
// an organization exists it is refused, so setup runs only once. An install
// with open sign-up has no setup: people sign up instead.
func (s *Service) SetUp(ctx context.Context, in Setup) (identity.Tokens, string, error) {
	if s.open {
		return identity.Tokens{}, "", apperr.ErrForbidden
	}
	return s.startOrganization(ctx, in, func(repo identity.Repository) error {
		if err := repo.LockSetup(ctx); err != nil {
			return err
		}
		if done, err := repo.HasOrganization(ctx); err != nil {
			return err
		} else if done {
			return apperr.ConflictError("this install is already set up")
		}
		return nil
	})
}

// SignUp creates an account with an organization it owns and a session, as
// SetUp does, on an install with open sign-up; any number of people may.
func (s *Service) SignUp(ctx context.Context, in Setup) (identity.Tokens, string, error) {
	if !s.open {
		return identity.Tokens{}, "", apperr.ErrForbidden
	}
	return s.startOrganization(ctx, in, func(identity.Repository) error { return nil })
}

// startOrganization creates the user, the organization they own and their
// session, after check passes in the same transaction.
func (s *Service) startOrganization(ctx context.Context, in Setup, check func(identity.Repository) error) (identity.Tokens, string, error) {
	email, name, err := identity.CleanRegistration(in.Email, in.Password, in.DisplayName)
	if err != nil {
		return identity.Tokens{}, "", err
	}
	subdomain := strings.TrimSpace(in.Subdomain)
	if subdomain == "" {
		subdomain = identity.SubdomainFor(in.Organization)
	}
	org, err := identity.CleanOrganization(subdomain, in.Organization)
	if err != nil {
		return identity.Tokens{}, "", err
	}
	hash, err := s.passwords.Hash(in.Password)
	if err != nil {
		return identity.Tokens{}, "", err
	}
	var user uuid.UUID
	err = s.store.Atomic(ctx, func(repo identity.Repository) error {
		if err := check(repo); err != nil {
			return err
		}
		user, err = repo.CreateUser(ctx, identity.NewUser{Kind: "human", Email: &email, DisplayName: name, PasswordHash: &hash})
		if errors.Is(err, apperr.ErrConflict) {
			return apperr.ConflictError("an account with this email already exists; log in instead")
		} else if err != nil {
			return err
		}
		id, err := createOrganization(ctx, repo, subdomain, org)
		if err != nil {
			return err
		}
		return repo.AddMember(ctx, id, user, identity.SetupRole)
	})
	if err != nil {
		return identity.Tokens{}, "", err
	}
	t, err := s.startSession(ctx, user)
	return t, subdomain, err
}

// createOrganization names a taken subdomain, so the caller can pick another.
// The organization's unique subdomain is what refuses it; a taken email is a
// conflict too, and is left as it is.
func createOrganization(ctx context.Context, repo identity.Repository, subdomain, name string) (uuid.UUID, error) {
	taken, err := repo.SubdomainTaken(ctx, subdomain)
	if err != nil {
		return uuid.Nil, err
	}
	if taken {
		return uuid.Nil, apperr.ConflictError("the address /" + subdomain + " is taken")
	}
	return repo.CreateOrganization(ctx, subdomain, name)
}

// CreateInviteLink makes the organization's invite link, revoking the one
// before, and returns its token once with what admins see of it.
func (s *Service) CreateInviteLink(ctx context.Context, m identity.Member) (string, identity.InviteLink, error) {
	if !m.CanInvite(identity.InviteLinkRole) {
		return "", identity.InviteLink{}, apperr.ErrForbidden
	}
	token := s.secrets.Random()
	var link identity.InviteLink
	err := s.store.Atomic(ctx, func(repo identity.Repository) error {
		if err := repo.RevokeInviteLinks(ctx, m.OrgID); err != nil {
			return err
		}
		err := repo.CreateInviteLink(ctx, identity.NewInviteLink{OrganizationID: m.OrgID, Role: identity.InviteLinkRole,
			TokenHash: s.secrets.Hash(token), CreatedByID: m.UserID, ExpiresAt: time.Now().Add(identity.InviteLinkTTL)})
		if err != nil {
			return err
		}
		link, err = repo.LiveInviteLink(ctx, m.OrgID)
		return err
	})
	return token, link, err
}

// InviteLink is the organization's live link, or nil when it has none.
func (s *Service) InviteLink(ctx context.Context, m identity.Member) (*identity.InviteLink, error) {
	if !m.IsAdmin() {
		return nil, apperr.ErrForbidden
	}
	link, err := s.store.LiveInviteLink(ctx, m.OrgID)
	if errors.Is(err, apperr.ErrNotFound) {
		return nil, nil
	}
	return &link, err
}

func (s *Service) RevokeInviteLink(ctx context.Context, m identity.Member) error {
	if !m.IsAdmin() {
		return apperr.ErrForbidden
	}
	return s.store.RevokeInviteLinks(ctx, m.OrgID)
}

// OpenInviteLink tells anyone holding a live link which organization it joins.
func (s *Service) OpenInviteLink(ctx context.Context, token string) (identity.OpenLink, error) {
	return s.store.OpenInviteLink(ctx, s.secrets.Hash(token))
}

// JoinWithLink adds the signed-in caller to the link's organization and
// returns its subdomain. Joining an organization one is in changes nothing.
func (s *Service) JoinWithLink(ctx context.Context, p identity.Principal, token string) (string, error) {
	if !p.IsSession() {
		return "", apperr.ErrForbidden
	}
	var subdomain string
	err := s.store.Atomic(ctx, func(repo identity.Repository) (err error) {
		subdomain, err = s.joinWithLink(ctx, repo, p.UserID, token)
		return err
	})
	return subdomain, err
}

func (s *Service) joinWithLink(ctx context.Context, repo identity.Repository, user uuid.UUID, token string) (string, error) {
	link, err := repo.OpenInviteLink(ctx, s.secrets.Hash(token))
	if errors.Is(err, apperr.ErrNotFound) {
		return "", apperr.ForbiddenError("this invite link has expired or was replaced; ask an admin for a new one")
	}
	if err != nil {
		return "", err
	}
	if _, _, err := repo.Membership(ctx, link.Subdomain, user); err == nil {
		return link.Subdomain, nil
	} else if !errors.Is(err, apperr.ErrNotFound) {
		return "", err
	}
	return link.Subdomain, repo.AddMember(ctx, link.OrganizationID, user, link.Role)
}

// RenameOrganization changes the organization's display name; its subdomain stays.
func (s *Service) RenameOrganization(ctx context.Context, m identity.Member, name string) error {
	if !m.IsAdmin() {
		return apperr.ErrForbidden
	}
	name, err := identity.CleanOrganization("org", name)
	if err != nil {
		return err
	}
	return s.store.RenameOrganization(ctx, m.OrgID, name)
}

// SetLogo checks and stores the organization's logo, returning its SHA-256.
func (s *Service) SetLogo(ctx context.Context, m identity.Member, data []byte) (string, error) {
	if !m.IsAdmin() {
		return "", apperr.ErrForbidden
	}
	logo, err := identity.NewLogo(data)
	if err != nil {
		return "", err
	}
	return logo.SHA256, s.store.SetLogo(ctx, m.OrgID, logo)
}

func (s *Service) DeleteLogo(ctx context.Context, m identity.Member) error {
	if !m.IsAdmin() {
		return apperr.ErrForbidden
	}
	return s.store.DeleteLogo(ctx, m.OrgID)
}

// Logo is served to anyone with its SHA-256, which only members and holders
// of an invite link are told.
func (s *Service) Logo(ctx context.Context, sha256 string) (identity.Logo, error) {
	return s.store.Logo(ctx, sha256)
}
