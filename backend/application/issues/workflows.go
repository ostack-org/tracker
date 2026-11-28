package issues

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// WorkflowList is the workflows that apply in a scope and, in a space, the
// scheme that picks one per work type.
type WorkflowList struct {
	Workflows []domain.Workflow      `json:"workflows"`
	Scheme    *domain.WorkflowScheme `json:"scheme,omitempty"`
}

// Workflows lists the organization's workflows and, in a space, its own.
func (s *Service) Workflows(ctx context.Context, m identity.Member, spaceKey string) (WorkflowList, error) {
	var out WorkflowList
	err := s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		space, err := scope(ctx, sp, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		if out.Workflows, err = repo.Workflows(ctx, space); err != nil || space == nil {
			return err
		}
		scheme, err := repo.Scheme(ctx, *space)
		out.Scheme = &scheme
		return err
	})
	return out, err
}

// CreateWorkflow adds a workflow to the organization or, as its admin, to a
// space. No issues follow it until a space picks it.
func (s *Service) CreateWorkflow(ctx context.Context, m identity.Member, in domain.WorkflowInput) (uuid.UUID, error) {
	d, err := in.Check()
	if err != nil {
		return uuid.Nil, err
	}
	for i := range d.Transitions {
		d.Transitions[i].ID = nil
	}
	var id uuid.UUID
	err = s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		if err := checkDefinition(ctx, repo, sp, d); err != nil {
			return err
		}
		id, err = repo.CreateWorkflow(ctx, sp, d)
		return taken(err, "a workflow")
	})
	return id, err
}

// SaveWorkflow replaces a workflow's definition. It refuses to drop a status
// issues following the workflow are in.
func (s *Service) SaveWorkflow(ctx context.Context, m identity.Member, id uuid.UUID, in domain.WorkflowInput) error {
	if in.Version == nil {
		return apperr.InvalidError("version is required")
	}
	d, err := in.Check()
	if err != nil {
		return err
	}
	return s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		current, err := ownWorkflow(ctx, repo, sp, id)
		if err != nil {
			return err
		}
		if err := checkDefinition(ctx, repo, sp, d); err != nil {
			return err
		}
		for i, t := range d.Transitions {
			if t.ID != nil && !slices.ContainsFunc(current.Transitions, func(c domain.WorkflowTransition) bool { return *c.ID == *t.ID }) {
				d.Transitions[i].ID = nil
			}
		}
		stranded, err := repo.Stranded(ctx, id, d.Statuses)
		if err != nil {
			return err
		}
		if len(stranded) > 0 {
			return domain.StrandedError("this change", stranded)
		}
		saved, err := repo.SaveWorkflow(ctx, id, *in.Version, d)
		if err == nil && !saved {
			return domain.ErrStale
		}
		return taken(err, "a workflow")
	})
}

// DeleteWorkflow removes a workflow no space uses. The default stays.
func (s *Service) DeleteWorkflow(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		w, err := ownWorkflow(ctx, repo, sp, id)
		if err != nil {
			return err
		}
		if w.Default {
			return apperr.ConflictError("the default workflow can't be deleted; make another one the default first")
		}
		ok, err := repo.DeleteWorkflow(ctx, id)
		if errors.Is(err, apperr.ErrInUse) {
			return apperr.ConflictError("a space uses this workflow; pick another one there first")
		}
		return found(ok, err)
	})
}

// SetDefaultWorkflow makes an organization-wide workflow the one every work
// type follows unless its space picks another. Org admins only.
func (s *Service) SetDefaultWorkflow(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.configure(ctx, m, "", func(repo domain.Repository, _ *uuid.UUID) error {
		w, err := ownWorkflow(ctx, repo, nil, id)
		if err != nil || w.Default {
			return err
		}
		old, err := repo.DefaultWorkflow(ctx)
		if err != nil {
			return err
		}
		stranded, err := repo.Stranded(ctx, old, statusIDs(w))
		if err != nil {
			return err
		}
		if len(stranded) > 0 {
			return domain.StrandedError("making "+w.Name+" the default", stranded)
		}
		return found(repo.SetDefaultWorkflow(ctx, id))
	})
}

// SetWorkflowScheme picks the workflow a space uses for each work type. A
// type may change workflow only when its issues are in statuses the new one
// has.
func (s *Service) SetWorkflowScheme(ctx context.Context, m identity.Member, spaceKey string, in domain.WorkflowScheme) error {
	if spaceKey == "" {
		return apperr.InvalidError("space is required")
	}
	scheme, err := in.Check()
	if err != nil {
		return err
	}
	return s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		a, err := spaces.Check(ctx, sp, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		statuses := map[uuid.UUID][]uuid.UUID{}
		pick := func(id uuid.UUID) error {
			if _, ok := statuses[id]; ok {
				return nil
			}
			w, err := ownWorkflow(ctx, repo, &a.ID, id)
			if errors.Is(err, apperr.ErrNotFound) {
				return apperr.InvalidError("unknown workflow " + id.String())
			}
			statuses[id] = statusIDs(w)
			return err
		}
		if scheme.Default != nil {
			if err := pick(*scheme.Default); err != nil {
				return err
			}
		}
		types, err := repo.Types(ctx, &a.ID)
		if err != nil {
			return err
		}
		for _, t := range scheme.Types {
			if !slices.ContainsFunc(types, func(c domain.ConfigType) bool { return c.ID == t.Type }) {
				return apperr.InvalidError("unknown work type " + t.Type.String())
			}
			if err := pick(t.Workflow); err != nil {
				return err
			}
		}
		orgDefault, err := repo.DefaultWorkflow(ctx)
		if err != nil {
			return err
		}
		for _, t := range types {
			before, err := repo.Workflow(ctx, a.ID, t.ID)
			if err != nil {
				return err
			}
			after := orgDefault
			if w := scheme.Workflow(t.ID); w != nil {
				after = *w
			}
			if before == after {
				continue
			}
			if err := pick(after); err != nil {
				return err
			}
			stranded, err := repo.StrandedInSpace(ctx, a.ID, t.ID, statuses[after])
			if err != nil {
				return err
			}
			if len(stranded) > 0 {
				return domain.StrandedError("changing the workflow of "+t.Name, stranded)
			}
		}
		return repo.SetScheme(ctx, a.ID, a.Key, scheme)
	})
}

// ownWorkflow is a workflow of exactly the given scope, or, for a space, one
// of the organization's when reading.
func ownWorkflow(ctx context.Context, repo domain.Repository, space *uuid.UUID, id uuid.UUID) (domain.Workflow, error) {
	w, owner, err := repo.WorkflowDefinition(ctx, id)
	if err != nil {
		return w, err
	}
	if owner != nil && (space == nil || *owner != *space) {
		return w, apperr.ErrNotFound
	}
	return w, nil
}

// checkDefinition checks what a definition refers to. An organization's
// workflow may hold any status, since spaces add theirs to it, but must start
// in an organization-wide one; a space's holds the organization's statuses
// and its own. Validators may name the custom fields of the scope.
func checkDefinition(ctx context.Context, repo domain.Repository, space *uuid.UUID, d domain.WorkflowDraft) error {
	for _, id := range d.Statuses {
		owner, err := repo.Status(ctx, id)
		if errors.Is(err, apperr.ErrNotFound) || (err == nil && owner != nil && space != nil && *owner != *space) {
			return apperr.InvalidError("unknown status " + id.String())
		}
		if err != nil {
			return err
		}
		if id == d.InitialStatus && owner != nil && space == nil {
			return apperr.InvalidError("an organization's workflow must start in an organization-wide status")
		}
	}
	fields, err := repo.Fields(ctx, space)
	if err != nil {
		return err
	}
	for _, t := range d.Transitions {
		for _, f := range t.CustomFields() {
			if !slices.ContainsFunc(fields, func(c domain.Field) bool { return c.ID == f }) {
				return apperr.InvalidError("transition " + t.Name + " requires a field that doesn't apply here")
			}
		}
	}
	return nil
}

func statusIDs(w domain.Workflow) []uuid.UUID {
	out := make([]uuid.UUID, len(w.Statuses))
	for i, s := range w.Statuses {
		out[i] = s.ID
	}
	return out
}
