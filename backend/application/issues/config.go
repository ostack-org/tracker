package issues

import (
	"context"
	"errors"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Config lists everything that applies in a space, or the organization-wide
// rows when spaceKey is empty.
func (s *Service) Config(ctx context.Context, m identity.Member, spaceKey string) (domain.Config, error) {
	var out domain.Config
	err := s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		space, err := scope(ctx, sp, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		if out.Types, err = repo.Types(ctx, space); err != nil {
			return err
		}
		if out.Statuses, err = repo.Statuses(ctx, space); err != nil {
			return err
		}
		if out.Priorities, err = repo.Priorities(ctx, space); err != nil {
			return err
		}
		if out.Resolutions, err = repo.Resolutions(ctx); err != nil {
			return err
		}
		out.Fields, err = repo.Fields(ctx, space)
		return err
	})
	return out, err
}

// inUse turns a refused delete into a readable conflict.
func inUse(err error, what string) error {
	if errors.Is(err, apperr.ErrInUse) {
		return apperr.ConflictError(what + " is in use; move its issues first")
	}
	return err
}

func (s *Service) CreateType(ctx context.Context, m identity.Member, in domain.TypeInput) (uuid.UUID, error) {
	name, err := domain.CleanName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	level := int32(0)
	if in.HierarchyLevel != nil {
		level = *in.HierarchyLevel
	}
	if level < -1 || level > 10 {
		return uuid.Nil, apperr.InvalidError("hierarchy_level must be between -1 and 10")
	}
	var id uuid.UUID
	err = s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) (err error) {
		id, err = repo.CreateType(ctx, sp, *name, domain.Blank(deref(in.Description)), level)
		return err
	})
	return id, err
}

// UpdateType renames or redescribes a type. Its hierarchy level is fixed,
// since existing parent links depend on it.
func (s *Service) UpdateType(ctx context.Context, m identity.Member, id uuid.UUID, in domain.TypeInput) error {
	if in.HierarchyLevel != nil {
		return apperr.InvalidError("hierarchy_level cannot change; create a new type")
	}
	name, err := domain.CleanName(in.Name, false)
	if err != nil {
		return err
	}
	return s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		return found(repo.UpdateType(ctx, sp, id, name, in.Description))
	})
}

func (s *Service) DeleteType(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		return inUse(found(repo.DeleteType(ctx, sp, id)), "this issue type")
	})
}

func (s *Service) CreatePriority(ctx context.Context, m identity.Member, in domain.PriorityInput) (uuid.UUID, error) {
	name, err := in.Check(true)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) (err error) {
		id, err = repo.CreatePriority(ctx, sp, *name, in.Color, in.SortOrder)
		return err
	})
	return id, err
}

func (s *Service) UpdatePriority(ctx context.Context, m identity.Member, id uuid.UUID, in domain.PriorityInput) error {
	name, err := in.Check(false)
	if err != nil {
		return err
	}
	return s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		return found(repo.UpdatePriority(ctx, sp, id, name, in.Color, in.SortOrder))
	})
}

func (s *Service) DeletePriority(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		return inUse(found(repo.DeletePriority(ctx, sp, id)), "this priority")
	})
}
