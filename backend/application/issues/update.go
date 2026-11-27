package issues

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
	"app/shared/patch"
)

// edit collects the new state of an issue and how it differs from the old.
type edit struct {
	repo    domain.Repository
	space   uuid.UUID
	old     domain.Record
	next    domain.Draft
	changes domain.ChangeList
}

func (s *Service) Update(ctx context.Context, m identity.Member, key string, in domain.Changes) (domain.Issue, error) {
	var out domain.Issue
	err := s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		if in.Version != nil && *in.Version != r.Version {
			return domain.ErrStale
		}
		e := &edit{repo: repo, space: a.ID, old: r, next: r.Draft()}
		for _, apply := range []func(context.Context, domain.Changes) error{
			e.text, e.kind, e.parent, e.priority, e.people, e.dates, e.labels,
		} {
			if err := apply(ctx, in); err != nil {
				return err
			}
		}
		fieldChanges, err := setFields(ctx, repo, r.ID, a.ID, in.Fields)
		if err != nil {
			return err
		}
		e.changes = append(e.changes, fieldChanges...)
		move, projectChanges, err := planProject(ctx, repo, r.ID, in.Project, in.Milestone)
		if err != nil {
			return err
		}
		e.changes = append(e.changes, projectChanges...)

		if len(e.changes) > 0 {
			saved, err := repo.Save(ctx, e.next)
			if err != nil {
				return err
			}
			if !saved {
				return domain.ErrStale
			}
			if err := move(ctx); err != nil {
				return err
			}
			if err := record(ctx, repo, a.ID, r.ID, r.Key, "issue.updated", e.changes); err != nil {
				return err
			}
		}
		out, err = view(ctx, repo, r.ID, a.Level)
		return err
	})
	return out, err
}

func (e *edit) text(_ context.Context, in domain.Changes) error {
	if in.Title.Set {
		t := strings.TrimSpace(in.Title.V)
		if err := domain.CheckTitle(t); err != nil || in.Title.Null {
			return apperr.InvalidError("title must be 1-255 characters")
		}
		e.next.Title = t
		e.changes.Add("title", "", e.old.Title, "", t)
	}
	if in.Description.Set {
		e.next.Description = domain.Blank(in.Description.V)
		e.changes.Add("description", "", deref(e.old.Description), "", deref(e.next.Description))
	}
	return nil
}

func (e *edit) kind(ctx context.Context, in domain.Changes) error {
	if !in.Type.Set {
		return nil
	}
	if in.Type.Null {
		return apperr.InvalidError("type cannot be empty")
	}
	t, err := resolveType(ctx, e.repo, e.space, in.Type.V)
	if err != nil {
		return err
	}
	if t.HierarchyLevel != e.old.HierarchyLevel {
		return apperr.InvalidError("the new type must be on the same hierarchy level (sub-task, standard, epic, ...)")
	}
	e.next.TypeID = t.ID
	e.changes.Add("type", e.old.TypeID.String(), e.old.TypeName, t.ID.String(), in.Type.V)
	return nil
}

func (e *edit) parent(ctx context.Context, in domain.Changes) error {
	if !in.Parent.Set {
		return nil
	}
	level, from := e.old.HierarchyLevel, domain.IDString(e.old.ParentID)
	if in.Parent.Null {
		if level < 0 {
			return apperr.InvalidError("a sub-task needs a parent")
		}
		e.next.ParentID = nil
		e.changes.Add("parent", from, e.old.ParentKey(), "", "")
		return nil
	}
	p, err := findParent(ctx, e.repo, in.Parent.V, level, e.space)
	if err != nil {
		return err
	}
	e.next.ParentID = &p.ID
	e.changes.Add("parent", from, e.old.ParentKey(), p.ID.String(), p.Key)
	return nil
}

func (e *edit) priority(ctx context.Context, in domain.Changes) error {
	if !in.Priority.Set {
		return nil
	}
	from, fromName := domain.IDString(e.old.PriorityID), deref(e.old.PriorityName)
	if in.Priority.Null {
		e.next.PriorityID = nil
		e.changes.Add("priority", from, fromName, "", "")
		return nil
	}
	id, err := resolvePriority(ctx, e.repo, e.space, in.Priority.V)
	if err != nil {
		return err
	}
	e.next.PriorityID = &id
	e.changes.Add("priority", from, fromName, id.String(), in.Priority.V)
	return nil
}

func (e *edit) people(ctx context.Context, in domain.Changes) error {
	for _, f := range []struct {
		name string
		in   patch.Opt[uuid.UUID]
		dst  **uuid.UUID
		old  *uuid.UUID
		from *string
	}{
		{"assignee", in.AssigneeID, &e.next.AssigneeID, e.old.AssigneeID, e.old.AssigneeName},
		{"reporter", in.ReporterID, &e.next.ReporterID, e.old.ReporterID, e.old.ReporterName},
	} {
		if !f.in.Set {
			continue
		}
		*f.dst = nil
		if !f.in.Null {
			if err := checkCanSee(ctx, e.repo, e.space, &f.in.V); err != nil {
				return err
			}
			*f.dst = &f.in.V
		}
		to := domain.IDString(*f.dst)
		e.changes.Add(f.name, domain.IDString(f.old), deref(f.from), to, to)
	}
	return nil
}

func (e *edit) dates(_ context.Context, in domain.Changes) error {
	for _, f := range []struct {
		name string
		in   patch.Opt[string]
		dst  **time.Time
		old  *time.Time
	}{
		{"start_date", in.StartDate, &e.next.StartDate, e.old.StartDate},
		{"due_date", in.DueDate, &e.next.DueDate, e.old.DueDate},
	} {
		if !f.in.Set {
			continue
		}
		var v *string
		if !f.in.Null {
			v = &f.in.V
		}
		d, err := domain.ParseDate(v, f.name)
		if err != nil {
			return err
		}
		*f.dst = d
		e.changes.Add(f.name, "", deref(domain.Date(f.old)), "", deref(domain.Date(d)))
	}
	return nil
}

func (e *edit) labels(ctx context.Context, in domain.Changes) error {
	if !in.Labels.Set {
		return nil
	}
	labels, err := domain.CleanLabels(in.Labels.V)
	if err != nil {
		return err
	}
	old, err := e.repo.Labels(ctx, e.old.ID)
	if err != nil || slices.Equal(old, labels) {
		return err
	}
	if err := e.repo.SetLabels(ctx, e.old.ID, labels); err != nil {
		return err
	}
	e.changes.Add("labels", "", strings.Join(old, " "), "", strings.Join(labels, " "))
	return nil
}

// record writes history and the matching event.
func record(ctx context.Context, repo domain.Repository, space, issue uuid.UUID, key, event string, changes []domain.Change) error {
	if err := repo.RecordChanges(ctx, issue, changes); err != nil {
		return err
	}
	fields := make([]string, len(changes))
	for i, c := range changes {
		fields[i] = c.Field
	}
	return repo.Publish(ctx, domain.Event{SpaceID: space, IssueID: issue, Type: event,
		Payload: map[string]any{"key": key, "fields": fields}})
}
