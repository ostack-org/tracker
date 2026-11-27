package projects

import (
	"context"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/projects"
	"app/shared/apperr"
)

// Kind says whose updates are meant.
type Kind string

const (
	OfProject    Kind = "project"
	OfInitiative Kind = "initiative"
)

func owner(ctx context.Context, repo domain.Repository, kind Kind, ref string) (domain.Owner, error) {
	if kind == OfProject {
		id, err := repo.ResolveProject(ctx, ref)
		return domain.Owner{ProjectID: &id}, err
	}
	id, err := repo.ResolveInitiative(ctx, ref)
	return domain.Owner{InitiativeID: &id}, err
}

func listUpdates(ctx context.Context, repo domain.Repository, m identity.Member, of domain.Owner) ([]domain.Update, error) {
	updates, err := repo.Updates(ctx, of)
	out := make([]domain.Update, 0, len(updates))
	for _, u := range updates {
		var author *uuid.UUID
		if u.Author != nil {
			author = &u.Author.ID
		}
		u.CanDelete = domain.DeletableBy(m, author)
		out = append(out, u)
	}
	return out, err
}

func (s *Service) Updates(ctx context.Context, m identity.Member, kind Kind, ref string) ([]domain.Update, error) {
	var out []domain.Update
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		of, err := owner(ctx, repo, kind, ref)
		if err != nil {
			return err
		}
		out, err = listUpdates(ctx, repo, m, of)
		return err
	})
	return out, err
}

func (s *Service) PostUpdate(ctx context.Context, m identity.Member, kind Kind, ref string, in domain.NewUpdate) (domain.Update, error) {
	var out domain.Update
	if err := domain.CanWrite(m); err != nil {
		return out, err
	}
	in, err := in.Prepare()
	if err != nil {
		return out, err
	}
	err = s.tx(ctx, m, func(repo domain.Repository) error {
		of, err := owner(ctx, repo, kind, ref)
		if err != nil {
			return err
		}
		id, err := repo.PostUpdate(ctx, of, in)
		if err != nil {
			return err
		}
		updates, err := listUpdates(ctx, repo, m, of)
		for _, u := range updates {
			if u.ID == id {
				out = u
			}
		}
		return err
	})
	return out, err
}

func (s *Service) DeleteUpdate(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(repo domain.Repository) error {
		author, err := repo.UpdateAuthor(ctx, id)
		if err != nil {
			return err
		}
		if !domain.DeletableBy(m, author) {
			return apperr.ErrForbidden
		}
		return repo.DeleteUpdate(ctx, id)
	})
}
