package projects

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/projects"
	"app/shared/apperr"
)

func listInitiatives(ctx context.Context, repo domain.Repository, m identity.Member, f domain.InitiativeFilter) ([]domain.Initiative, error) {
	records, err := repo.Initiatives(ctx, f)
	out := make([]domain.Initiative, 0, len(records))
	for _, r := range records {
		out = append(out, r.View(m))
	}
	return out, err
}

func (s *Service) ListInitiatives(ctx context.Context, m identity.Member, status string) ([]domain.Initiative, error) {
	var out []domain.Initiative
	err := s.tx(ctx, m, func(repo domain.Repository) (err error) {
		f := domain.InitiativeFilter{}
		if status != "" {
			f.Status = &status
		}
		out, err = listInitiatives(ctx, repo, m, f)
		return err
	})
	return out, err
}

// findInitiative is the stored initiative, or apperr.ErrNotFound.
func findInitiative(ctx context.Context, repo domain.Repository, id uuid.UUID) (domain.InitiativeRecord, error) {
	records, err := repo.Initiatives(ctx, domain.InitiativeFilter{ID: &id})
	if err != nil {
		return domain.InitiativeRecord{}, err
	}
	if len(records) == 0 {
		return domain.InitiativeRecord{}, apperr.ErrNotFound
	}
	return records[0], nil
}

// getInitiative reads one initiative with its projects and latest update.
func getInitiative(ctx context.Context, repo domain.Repository, m identity.Member, id uuid.UUID) (domain.Initiative, error) {
	r, err := findInitiative(ctx, repo, id)
	if err != nil {
		return domain.Initiative{}, err
	}
	n := r.View(m)
	if n.Projects, err = listProjects(ctx, repo, m, domain.ProjectFilter{InitiativeID: &id}); err != nil {
		return n, err
	}
	updates, err := listUpdates(ctx, repo, m, domain.Owner{InitiativeID: &id})
	if len(updates) > 0 {
		n.Latest = &updates[0]
	}
	return n, err
}

func (s *Service) GetInitiative(ctx context.Context, m identity.Member, ref string) (domain.Initiative, error) {
	var out domain.Initiative
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		out, err = getInitiative(ctx, repo, m, id)
		return err
	})
	return out, err
}

// setProjects replaces an initiative's projects, when given.
func setProjects(ctx context.Context, repo domain.Repository, id uuid.UUID, refs *[]string) error {
	if refs == nil {
		return nil
	}
	if err := repo.ClearProjects(ctx, id); err != nil {
		return err
	}
	for _, ref := range *refs {
		p, err := repo.ResolveProject(ctx, ref)
		if errors.Is(err, apperr.ErrNotFound) {
			return apperr.InvalidError("unknown project " + strconv.Quote(ref))
		}
		if err != nil {
			return err
		}
		if err := repo.Link(ctx, p, id); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) CreateInitiative(ctx context.Context, m identity.Member, in domain.InitiativeChanges) (domain.Initiative, error) {
	var out domain.Initiative
	if err := domain.CanWrite(m); err != nil {
		return out, err
	}
	if !in.Name.Set {
		return out, domain.ErrNameRequired
	}
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		fields, err := domain.NewInitiativeFields(m.UserID).Apply(ctx, repo, in)
		if err != nil {
			return err
		}
		id, err := repo.CreateInitiative(ctx, fields)
		if err != nil {
			return err
		}
		if err := setProjects(ctx, repo, id, in.Projects); err != nil {
			return err
		}
		out, err = getInitiative(ctx, repo, m, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateInitiative(ctx context.Context, m identity.Member, ref string, in domain.InitiativeChanges) (domain.Initiative, error) {
	var out domain.Initiative
	err := s.write(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		current, err := findInitiative(ctx, repo, id)
		if err != nil {
			return err
		}
		fields, err := current.Fields.Apply(ctx, repo, in)
		if err != nil {
			return err
		}
		if err := repo.UpdateInitiative(ctx, id, fields); err != nil {
			return err
		}
		if err := setProjects(ctx, repo, id, in.Projects); err != nil {
			return err
		}
		out, err = getInitiative(ctx, repo, m, id)
		return err
	})
	return out, err
}

// DeleteInitiative is for its owner, its creator and org admins. Its
// projects stay.
func (s *Service) DeleteInitiative(ctx context.Context, m identity.Member, ref string) error {
	return s.tx(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		current, err := findInitiative(ctx, repo, id)
		if err != nil {
			return err
		}
		if !current.View(m).CanDelete {
			return apperr.ErrForbidden
		}
		return repo.DeleteInitiative(ctx, id)
	})
}
