package spaces

import (
	"context"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Groups are organization-wide, managed by org admins.
func (s *Service) Groups(ctx context.Context, m identity.Member) ([]spaces.Group, error) {
	out := []spaces.Group{}
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		groups, err := repo.Groups(ctx)
		out = append(out, groups...)
		return err
	})
	return out, err
}

func (s *Service) CreateGroup(ctx context.Context, m identity.Member, name string) (uuid.UUID, error) {
	if !m.IsAdmin() {
		return uuid.Nil, apperr.ErrForbidden
	}
	name, err := spaces.CleanGroupName(name)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.store.InTenant(ctx, m, func(repo spaces.Repository) (err error) {
		id, err = repo.CreateGroup(ctx, name)
		return err
	})
	return id, err
}

func (s *Service) SetGroupMember(ctx context.Context, m identity.Member, group, user uuid.UUID, member bool) error {
	if !m.IsAdmin() {
		return apperr.ErrForbidden
	}
	return s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		if ok, err := repo.GroupExists(ctx, group); err != nil || !ok {
			return found404(ok, err)
		}
		if member {
			return repo.AddGroupMember(ctx, group, user)
		}
		return found404(repo.RemoveGroupMember(ctx, group, user))
	})
}
