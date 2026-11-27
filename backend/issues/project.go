package issues

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"app/platform/apperr"
	"app/platform/db/store"
)

// Projects live above spaces. An issue's descendants follow it into a
// project unless they were already in another one, as in Linear.

type placement struct {
	project, milestone         *uuid.UUID
	projectName, milestoneName string
}

func current(ctx context.Context, q *store.Queries, id uuid.UUID) (placement, error) {
	pr, err := q.IssueProject(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return placement{}, nil
	}
	if err != nil {
		return placement{}, err
	}
	return placement{&pr.ProjectID, pr.MilestoneID, pr.ProjectName, deref(pr.MilestoneName)}, nil
}

func resolveProject(ctx context.Context, q *store.Queries, ref string) (uuid.UUID, string, error) {
	p, err := q.ResolveProjectRef(ctx, ref)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, "", apperr.InvalidError("unknown project " + strconv.Quote(ref))
	}
	return p.ID, p.Name, err
}

func resolveMilestone(ctx context.Context, q *store.Queries, project *uuid.UUID, ref string) (uuid.UUID, string, error) {
	if project == nil {
		return uuid.Nil, "", apperr.InvalidError("a milestone needs a project")
	}
	m, err := q.ResolveMilestoneRef(ctx, store.ResolveMilestoneRefParams{ProjectID: *project, Ref: ref})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, "", apperr.InvalidError("the project has no milestone " + strconv.Quote(ref))
	}
	return m.ID, m.Name, err
}

// initProject places a new issue: the given project, or its parent's.
func initProject(ctx context.Context, q *store.Queries, id uuid.UUID, parent *uuid.UUID, project, milestone *string) error {
	var to placement
	var err error
	if project != nil && *project != "" {
		if p, n, err := resolveProject(ctx, q, *project); err != nil {
			return err
		} else {
			to.project, to.projectName = &p, n
		}
	} else if project == nil && parent != nil {
		if to, err = current(ctx, q, *parent); err != nil {
			return err
		}
	}
	if milestone != nil && *milestone != "" {
		m, _, err := resolveMilestone(ctx, q, to.project, *milestone)
		if err != nil {
			return err
		}
		to.milestone = &m
	}
	if to.project == nil {
		return nil
	}
	if err := q.SetProjectTree(ctx, store.SetProjectTreeParams{ID: id, ProjectID: to.project}); err != nil {
		return err
	}
	return q.SetMilestoneTree(ctx, store.SetMilestoneTreeParams{ID: id, ProjectID: to.project, MilestoneID: to.milestone})
}

// planProject validates a project or milestone change and returns the move
// to run after the issue row is updated, plus the history items.
func planProject(ctx context.Context, q *store.Queries, id uuid.UUID, project, milestone Opt[string]) (func() error, []change, error) {
	noop := func() error { return nil }
	if !project.Set && !milestone.Set {
		return noop, nil, nil
	}
	from, err := current(ctx, q, id)
	if err != nil {
		return nil, nil, err
	}
	to := from
	if project.Set {
		to = placement{}
		if !project.Null && project.V != "" {
			p, n, err := resolveProject(ctx, q, project.V)
			if err != nil {
				return nil, nil, err
			}
			to.project, to.projectName = &p, n
			if from.project != nil && *from.project == p {
				to.milestone, to.milestoneName = from.milestone, from.milestoneName
			}
		}
	}
	if milestone.Set {
		to.milestone, to.milestoneName = nil, ""
		if !milestone.Null && milestone.V != "" {
			m, n, err := resolveMilestone(ctx, q, to.project, milestone.V)
			if err != nil {
				return nil, nil, err
			}
			to.milestone, to.milestoneName = &m, n
		}
	}
	var changes []change
	if idStr(from.project) != idStr(to.project) {
		changes = append(changes, change{"project", idStr(from.project), from.projectName, idStr(to.project), to.projectName})
	}
	if idStr(from.milestone) != idStr(to.milestone) {
		changes = append(changes, change{"milestone", idStr(from.milestone), from.milestoneName, idStr(to.milestone), to.milestoneName})
	}
	if len(changes) == 0 {
		return noop, nil, nil
	}
	return func() error {
		if idStr(from.project) != idStr(to.project) {
			if err := q.SetProjectTree(ctx, store.SetProjectTreeParams{ID: id, ProjectID: to.project, OldProject: from.project}); err != nil {
				return err
			}
			from.milestone = nil
		}
		if to.project == nil {
			return nil
		}
		return q.SetMilestoneTree(ctx, store.SetMilestoneTreeParams{ID: id, ProjectID: to.project, OldMilestone: from.milestone, MilestoneID: to.milestone})
	}, changes, nil
}
