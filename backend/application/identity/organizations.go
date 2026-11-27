package identity

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// Member resolves the caller's membership. Non-members cannot tell whether the organization exists.
func (s *Service) Member(ctx context.Context, p identity.Principal, subdomain string) (identity.Member, error) {
	if !p.IsSession() && p.TokenOrg != subdomain {
		return identity.Member{}, apperr.ErrNotFound
	}
	org, role, err := s.store.Membership(ctx, subdomain, p.UserID)
	if err != nil {
		return identity.Member{}, err
	}
	return identity.Member{Principal: p, OrgID: org, Role: role}, nil
}

// Profile is the caller and the organizations they may act in.
func (s *Service) Profile(ctx context.Context, p identity.Principal) (identity.User, []identity.Organization, error) {
	u, err := s.store.Profile(ctx, p.UserID)
	if err != nil {
		return u, nil, err
	}
	orgs, err := s.store.Organizations(ctx, p.UserID)
	if !p.IsSession() {
		orgs = slices.DeleteFunc(orgs, func(o identity.Organization) bool { return o.Subdomain != p.TokenOrg })
	}
	return u, orgs, err
}

func (s *Service) Members(ctx context.Context, m identity.Member) ([]identity.Account, error) {
	return s.store.Members(ctx, m)
}

func (s *Service) CreateOrganization(ctx context.Context, p identity.Principal, subdomain, name string) error {
	name, err := identity.CleanOrganization(subdomain, name)
	if err != nil {
		return err
	}
	return s.store.Atomic(ctx, func(repo identity.Repository) error {
		id, err := repo.CreateOrganization(ctx, subdomain, name)
		if err != nil {
			return err
		}
		return repo.AddMember(ctx, id, p.UserID, "owner")
	})
}

// Invite returns the token once; the caller delivers it.
func (s *Service) Invite(ctx context.Context, m identity.Member, email, role string) (string, error) {
	if !m.CanInvite(role) {
		return "", apperr.ErrForbidden
	}
	if err := identity.CheckInviteRole(role); err != nil {
		return "", err
	}
	email, err := identity.CleanEmail(email)
	if err != nil {
		return "", err
	}
	token := s.secrets.Random()
	err = s.store.CreateInvite(ctx, identity.NewInvite{OrganizationID: m.OrgID, Email: email, Role: role,
		TokenHash: s.secrets.Hash(token), InvitedByID: m.UserID, ExpiresAt: time.Now().Add(identity.InviteTTL)})
	return token, err
}

// AcceptInvite joins the invite's organization and returns its subdomain.
func (s *Service) AcceptInvite(ctx context.Context, p identity.Principal, token string) (string, error) {
	var subdomain string
	err := s.store.Atomic(ctx, func(repo identity.Repository) error {
		u, err := repo.Profile(ctx, p.UserID)
		if err != nil {
			return err
		}
		if u.Email == nil {
			return apperr.ErrForbidden
		}
		subdomain, err = s.acceptInvite(ctx, repo, p.UserID, *u.Email, token)
		return err
	})
	return subdomain, err
}

func (s *Service) acceptInvite(ctx context.Context, repo identity.Repository, user uuid.UUID, email, token string) (string, error) {
	inv, err := repo.OpenInvite(ctx, s.secrets.Hash(token))
	if errors.Is(err, apperr.ErrNotFound) || (err == nil && !strings.EqualFold(inv.Email, email)) {
		return "", apperr.ErrForbidden
	}
	if err != nil {
		return "", err
	}
	if err := repo.AddMember(ctx, inv.OrganizationID, user, inv.Role); err != nil {
		return "", err
	}
	return inv.Subdomain, repo.MarkInviteAccepted(ctx, inv.ID)
}

func (s *Service) CreateAgent(ctx context.Context, m identity.Member, name, runtime string) (uuid.UUID, error) {
	if !m.IsAdmin() {
		return uuid.Nil, apperr.ErrForbidden
	}
	name, err := identity.CleanAgent(name, runtime)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.store.InTenant(ctx, m, func(repo identity.Repository) error {
		user, err := repo.CreateUser(ctx, identity.NewUser{Kind: "agent", DisplayName: name})
		if err != nil {
			return err
		}
		if err := repo.AddMember(ctx, m.OrgID, user, "agent"); err != nil {
			return err
		}
		id, err = repo.CreateAgent(ctx, m.OrgID, user, runtime)
		return err
	})
	return id, err
}
