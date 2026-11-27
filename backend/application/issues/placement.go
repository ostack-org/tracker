package issues

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"

	domain "app/domain/issues"
	"app/shared/apperr"
	"app/shared/patch"
)

// Projects live above spaces. An issue's descendants follow it into a
// project unless they were already in another one, as in Linear.

type placement struct {
	project, milestone         *uuid.UUID
	projectName, milestoneName string
}

func current(ctx context.Context, repo domain.Repository, issue uuid.UUID) (placement, error) {
	p, err := repo.Placement(ctx, issue)
	var out placement
	if p.Project != nil {
		out.project, out.projectName = &p.Project.ID, p.Project.Name
	}
	if p.Milestone != nil {
		out.milestone, out.milestoneName = &p.Milestone.ID, p.Milestone.Name
	}
	return out, err
}

func resolveProject(ctx context.Context, repo domain.Repository, ref string) (domain.Ref, error) {
	p, err := repo.ResolveProject(ctx, ref)
	if errors.Is(err, apperr.ErrNotFound) {
		return p, apperr.InvalidError("unknown project " + strconv.Quote(ref))
	}
	return p, err
}

func resolveMilestone(ctx context.Context, repo domain.Repository, project *uuid.UUID, ref string) (domain.Ref, error) {
	if project == nil {
		return domain.Ref{}, apperr.InvalidError("a milestone needs a project")
	}
	m, err := repo.ResolveMilestone(ctx, *project, ref)
	if errors.Is(err, apperr.ErrNotFound) {
		return m, apperr.InvalidError("the project has no milestone " + strconv.Quote(ref))
	}
	return m, err
}

// initProject places a new issue: the given project, or its parent's.
func initProject(ctx context.Context, repo domain.Repository, issue uuid.UUID, parent *uuid.UUID, project, milestone *string) error {
	var to placement
	if project != nil && *project != "" {
		p, err := resolveProject(ctx, repo, *project)
		if err != nil {
			return err
		}
		to.project, to.projectName = &p.ID, p.Name
	} else if project == nil && parent != nil {
		var err error
		if to, err = current(ctx, repo, *parent); err != nil {
			return err
		}
	}
	if milestone != nil && *milestone != "" {
		m, err := resolveMilestone(ctx, repo, to.project, *milestone)
		if err != nil {
			return err
		}
		to.milestone = &m.ID
	}
	if to.project == nil {
		return nil
	}
	if err := repo.SetProject(ctx, issue, to.project, nil); err != nil {
		return err
	}
	return repo.SetMilestone(ctx, issue, to.project, to.milestone, nil)
}

// planProject validates a project or milestone change and returns the move
// to run after the issue is saved, plus the history items.
func planProject(ctx context.Context, repo domain.Repository, issue uuid.UUID, project, milestone patch.Opt[string]) (func(context.Context) error, []domain.Change, error) {
	noop := func(context.Context) error { return nil }
	if !project.Set && !milestone.Set {
		return noop, nil, nil
	}
	from, err := current(ctx, repo, issue)
	if err != nil {
		return nil, nil, err
	}
	to := from
	if project.Set {
		to = placement{}
		if !project.Null && project.V != "" {
			p, err := resolveProject(ctx, repo, project.V)
			if err != nil {
				return nil, nil, err
			}
			to.project, to.projectName = &p.ID, p.Name
			if from.project != nil && *from.project == p.ID {
				to.milestone, to.milestoneName = from.milestone, from.milestoneName
			}
		}
	}
	if milestone.Set {
		to.milestone, to.milestoneName = nil, ""
		if !milestone.Null && milestone.V != "" {
			m, err := resolveMilestone(ctx, repo, to.project, milestone.V)
			if err != nil {
				return nil, nil, err
			}
			to.milestone, to.milestoneName = &m.ID, m.Name
		}
	}
	var changes domain.ChangeList
	moved := domain.IDString(from.project) != domain.IDString(to.project)
	if moved {
		changes.Add("project", domain.IDString(from.project), from.projectName, domain.IDString(to.project), to.projectName)
	}
	if a, b := domain.IDString(from.milestone), domain.IDString(to.milestone); a != b {
		changes.Add("milestone", a, from.milestoneName, b, to.milestoneName)
	}
	if len(changes) == 0 {
		return noop, nil, nil
	}
	return func(ctx context.Context) error {
		oldMilestone := from.milestone
		if moved {
			if err := repo.SetProject(ctx, issue, to.project, from.project); err != nil {
				return err
			}
			oldMilestone = nil
		}
		if to.project == nil {
			return nil
		}
		return repo.SetMilestone(ctx, issue, to.project, to.milestone, oldMilestone)
	}, changes, nil
}
