package projects

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"

	identity "app/domain/identity"
	issues "app/domain/issues"
	domain "app/domain/projects"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// ListFilter narrows a project list.
type ListFilter struct {
	Status     string
	Initiative string // id or name
}

func (s *Service) ListProjects(ctx context.Context, m identity.Member, in ListFilter) ([]domain.Project, error) {
	var out []domain.Project
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		f := domain.ProjectFilter{}
		if in.Status != "" {
			f.Status = &in.Status
		}
		if in.Initiative != "" {
			id, err := repo.ResolveInitiative(ctx, in.Initiative)
			if err != nil {
				return err
			}
			f.InitiativeID = &id
		}
		var err error
		out, err = listProjects(ctx, repo, m, f)
		return err
	})
	return out, err
}

// listProjects reads projects with their initiatives and milestones.
func listProjects(ctx context.Context, repo domain.Repository, m identity.Member, f domain.ProjectFilter) ([]domain.Project, error) {
	records, err := repo.Projects(ctx, f)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Project, 0, len(records))
	ids := make([]uuid.UUID, len(records))
	at := map[uuid.UUID]int{}
	for i, r := range records {
		ids[i], at[r.Project.ID] = r.Project.ID, i
		out = append(out, r.View(m))
	}
	if len(ids) == 0 {
		return out, nil
	}
	initiatives, err := repo.InitiativesOf(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, n := range initiatives {
		p := &out[at[n.ProjectID]]
		p.Initiatives = append(p.Initiatives, n.Ref)
	}
	milestones, err := repo.Milestones(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, ms := range milestones {
		p := &out[at[ms.ProjectID]]
		p.Milestones = append(p.Milestones, ms.Milestone)
	}
	return out, nil
}

// findProject is the stored project, or apperr.ErrNotFound.
func findProject(ctx context.Context, repo domain.Repository, id uuid.UUID) (domain.ProjectRecord, error) {
	records, err := repo.Projects(ctx, domain.ProjectFilter{ID: &id})
	if err != nil {
		return domain.ProjectRecord{}, err
	}
	if len(records) == 0 {
		return domain.ProjectRecord{}, apperr.ErrNotFound
	}
	return records[0], nil
}

// getProject reads one project with its members, spaces and latest update.
func getProject(ctx context.Context, repo domain.Repository, m identity.Member, id uuid.UUID) (domain.Project, error) {
	found, err := listProjects(ctx, repo, m, domain.ProjectFilter{ID: &id})
	if err != nil {
		return domain.Project{}, err
	}
	if len(found) == 0 {
		return domain.Project{}, apperr.ErrNotFound
	}
	p := found[0]
	members, err := repo.Members(ctx, id)
	if err != nil {
		return p, err
	}
	p.Members = append([]spaces.Person{}, members...)
	in, err := repo.Spaces(ctx, id)
	if err != nil {
		return p, err
	}
	p.Spaces = append([]domain.SpaceRef{}, in...)
	updates, err := listUpdates(ctx, repo, m, domain.Owner{ProjectID: &id})
	if len(updates) > 0 {
		p.Latest = &updates[0]
	}
	return p, err
}

func (s *Service) GetProject(ctx context.Context, m identity.Member, ref string) (domain.Project, error) {
	var out domain.Project
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		out, err = getProject(ctx, repo, m, id)
		return err
	})
	return out, err
}

// setRelations replaces a project's initiatives and members, where given.
func setRelations(ctx context.Context, repo domain.Repository, id uuid.UUID, in domain.ProjectChanges) error {
	if in.Initiatives != nil {
		if err := repo.ClearInitiatives(ctx, id); err != nil {
			return err
		}
		for _, ref := range *in.Initiatives {
			n, err := repo.ResolveInitiative(ctx, ref)
			if errors.Is(err, apperr.ErrNotFound) {
				return apperr.InvalidError("unknown initiative " + strconv.Quote(ref))
			}
			if err != nil {
				return err
			}
			if err := repo.Link(ctx, id, n); err != nil {
				return err
			}
		}
	}
	if in.MemberIDs != nil {
		if err := repo.ClearMembers(ctx, id); err != nil {
			return err
		}
		for _, u := range *in.MemberIDs {
			if err := domain.CheckMember(ctx, repo, u); err != nil {
				return err
			}
			if err := repo.AddMember(ctx, id, u); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *Service) CreateProject(ctx context.Context, m identity.Member, in domain.ProjectChanges) (domain.Project, error) {
	var out domain.Project
	if err := domain.CanWrite(m); err != nil {
		return out, err
	}
	if !in.Name.Set {
		return out, domain.ErrNameRequired
	}
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		fields, err := domain.NewProjectFields(m.UserID).Apply(ctx, repo, in)
		if err != nil {
			return err
		}
		id, err := repo.CreateProject(ctx, fields)
		if err != nil {
			return err
		}
		// A new project's lead is its first member.
		if in.MemberIDs == nil && fields.LeadID != nil {
			in.MemberIDs = &[]uuid.UUID{*fields.LeadID}
		}
		if err := setRelations(ctx, repo, id, in); err != nil {
			return err
		}
		out, err = getProject(ctx, repo, m, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateProject(ctx context.Context, m identity.Member, ref string, in domain.ProjectChanges) (domain.Project, error) {
	var out domain.Project
	err := s.write(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		current, err := findProject(ctx, repo, id)
		if err != nil {
			return err
		}
		fields, err := current.Fields.Apply(ctx, repo, in)
		if err != nil {
			return err
		}
		if err := repo.UpdateProject(ctx, id, fields); err != nil {
			return err
		}
		if err := setRelations(ctx, repo, id, in); err != nil {
			return err
		}
		out, err = getProject(ctx, repo, m, id)
		return err
	})
	return out, err
}

// DeleteProject is for its lead, its creator and org admins. Its work items
// stay in their spaces.
func (s *Service) DeleteProject(ctx context.Context, m identity.Member, ref string) error {
	return s.tx(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		current, err := findProject(ctx, repo, id)
		if err != nil {
			return err
		}
		if !current.View(m).CanDelete {
			return apperr.ErrForbidden
		}
		return repo.DeleteProject(ctx, id)
	})
}

func (s *Service) Items(ctx context.Context, m identity.Member, ref string) ([]domain.Item, error) {
	out := []domain.Item{}
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		id, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		items, err := repo.Items(ctx, id)
		out = append(out, items...)
		return err
	})
	return out, err
}

// SaveMilestone creates a milestone, or changes the one with the given id.
func (s *Service) SaveMilestone(ctx context.Context, m identity.Member, ref string, id *uuid.UUID, in domain.MilestoneChanges) (domain.Milestone, error) {
	var out domain.Milestone
	if err := domain.CanWrite(m); err != nil {
		return out, err
	}
	if id == nil && !in.Name.Set {
		return out, domain.ErrNameRequired
	}
	err := s.tx(ctx, m, func(repo domain.Repository) error {
		project, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		var fields domain.MilestoneFields
		if id != nil {
			if fields, err = repo.Milestone(ctx, project, *id); err != nil {
				return err
			}
		}
		if fields, err = fields.Apply(in); err != nil {
			return err
		}
		saved := uuid.Nil
		if id == nil {
			if saved, err = repo.CreateMilestone(ctx, project, fields); err != nil {
				return err
			}
		} else {
			saved = *id
			if err := repo.UpdateMilestone(ctx, project, saved, fields); err != nil {
				return err
			}
		}
		out = domain.Milestone{ID: saved, Name: fields.Name, Description: fields.Description, TargetDate: issues.Date(fields.TargetDate)}
		return nil
	})
	return out, err
}

func (s *Service) DeleteMilestone(ctx context.Context, m identity.Member, ref string, id uuid.UUID) error {
	return s.write(ctx, m, func(repo domain.Repository) error {
		project, err := repo.ResolveProject(ctx, ref)
		if err != nil {
			return err
		}
		ok, err := repo.DeleteMilestone(ctx, project, id)
		if err == nil && !ok {
			return apperr.ErrNotFound
		}
		return err
	})
}
