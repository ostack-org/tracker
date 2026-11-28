package issues

import (
	"context"
	"errors"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	"app/shared/apperr"
)

// CreateStatus adds a status to the default workflow, reachable from any
// other, and places it on the boards that can show it.
func (s *Service) CreateStatus(ctx context.Context, m identity.Member, in domain.StatusInput) (uuid.UUID, error) {
	name, err := domain.CleanName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	category := "in_progress"
	if in.Category != nil {
		category = *in.Category
	}
	if err := domain.CheckCategory(&category); err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		if id, err = repo.CreateStatus(ctx, sp, *name, domain.Blank(deref(in.Description)), category); err != nil {
			return taken(err, "a status")
		}
		return repo.OfferStatus(ctx, sp, id, *name, category)
	})
	return id, err
}

func (s *Service) UpdateStatus(ctx context.Context, m identity.Member, id uuid.UUID, in domain.StatusInput) error {
	name, err := domain.CleanName(in.Name, false)
	if err != nil {
		return err
	}
	if err := domain.CheckCategory(in.Category); err != nil {
		return err
	}
	if err := domain.CheckStatusColor(in.Color); err != nil {
		return err
	}
	return s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		if name != nil {
			if err := repo.RenameStatusTransitions(ctx, id, *name); err != nil {
				return err
			}
		}
		return taken(found(repo.UpdateStatus(ctx, sp, id, domain.StatusChange{
			Name: name, Category: in.Category, Description: in.Description, Color: in.Color})), "a status")
	})
}

// DeleteStatus removes an unused status from workflows and boards.
func (s *Service) DeleteStatus(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		owner, err := repo.Status(ctx, id)
		if errors.Is(err, apperr.ErrNotFound) || (err == nil && !sameSpace(owner, sp)) {
			return apperr.ErrNotFound
		}
		if err != nil {
			return err
		}
		if used, err := repo.StatusInUse(ctx, id); err != nil || used {
			if err == nil {
				err = apperr.ConflictError("this status is in use; move its work items first")
			}
			return err
		}
		if initial, err := repo.IsInitialStatus(ctx, id); err != nil || initial {
			if err == nil {
				err = apperr.ConflictError("new work items start in this status, so it can't be deleted")
			}
			return err
		}
		return inUse(repo.DeleteStatus(ctx, sp, id), "this status")
	})
}

func sameSpace(a, b *uuid.UUID) bool {
	return (a == nil && b == nil) || (a != nil && b != nil && *a == *b)
}
