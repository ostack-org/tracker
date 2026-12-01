package identity

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// SetupNeeded reports whether the install still waits for its first-run
// setup, which is so until it has an organization.
func (s *Service) SetupNeeded(ctx context.Context) (bool, error) {
	has, err := s.store.HasOrganization(ctx)
	return !has, err
}

// Setup is what the person installing gives: their account and the organization.
type Setup struct {
	Email, Password, DisplayName string
	Organization                 string
}

// SetUp creates the first user, the organization they own and their session,
// and returns the session's tokens with the organization's subdomain. Once
// an organization exists it is refused, so setup runs only once.
func (s *Service) SetUp(ctx context.Context, in Setup) (identity.Tokens, string, error) {
	email, name, err := identity.CleanRegistration(in.Email, in.Password, in.DisplayName)
	if err != nil {
		return identity.Tokens{}, "", err
	}
	subdomain := identity.SubdomainFor(in.Organization)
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
		if err := repo.LockSetup(ctx); err != nil {
			return err
		}
		if done, err := repo.HasOrganization(ctx); err != nil {
			return err
		} else if done {
			return apperr.ConflictError("this install is already set up")
		}
		if user, err = repo.CreateUser(ctx, identity.NewUser{Kind: "human", Email: &email, DisplayName: name, PasswordHash: &hash}); err != nil {
			return err
		}
		id, err := repo.CreateOrganization(ctx, subdomain, org)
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
