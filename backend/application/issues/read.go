package issues

import (
	"context"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
)

// view assembles an issue as a caller at the given level sees it.
func view(ctx context.Context, repo domain.Repository, id uuid.UUID, l spaces.Level) (domain.Issue, error) {
	r, err := repo.Record(ctx, id)
	if err != nil {
		return domain.Issue{}, err
	}
	out := domain.Issue{
		ID: r.ID, Key: r.Key, Space: r.SpaceKey, Title: r.Title, Description: r.Description,
		Type:      domain.Type{ID: r.TypeID, Name: r.TypeName, HierarchyLevel: r.HierarchyLevel},
		Status:    domain.Status{ID: r.StatusID, Name: r.StatusName, Category: r.StatusCategory},
		Assignee:  spaces.PersonOf(r.AssigneeID, r.AssigneeName),
		Reporter:  spaces.PersonOf(r.ReporterID, r.ReporterName),
		Creator:   spaces.PersonOf(r.CreatorID, r.CreatorName),
		StartDate: domain.Date(r.StartDate), DueDate: domain.Date(r.DueDate),
		Version: r.Version, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ResolvedAt: r.ResolvedAt,
		Permission: l, Children: []domain.Summary{}, Labels: []string{},
	}
	if r.PriorityID != nil {
		out.Priority = &domain.Ref{ID: *r.PriorityID, Name: deref(r.PriorityName)}
	}
	if r.ResolutionID != nil {
		out.Resolution = &domain.Ref{ID: *r.ResolutionID, Name: deref(r.ResolutionName)}
	}
	if r.ParentNumber != nil {
		out.Parent = &domain.Summary{Key: r.ParentKey(), Title: deref(r.ParentTitle)}
	}
	kids, err := repo.Children(ctx, r.ID)
	if err != nil {
		return out, err
	}
	out.Children = append(out.Children, kids...)
	labels, err := repo.Labels(ctx, r.ID)
	if err != nil {
		return out, err
	}
	out.Labels = append(out.Labels, labels...)
	placed, err := repo.Placement(ctx, r.ID)
	if err != nil {
		return out, err
	}
	out.Project, out.Milestone = placed.Project, placed.Milestone
	vals, err := repo.Values(ctx, []uuid.UUID{r.ID})
	if err != nil {
		return out, err
	}
	out.Fields = domain.CollectValues(vals)[r.ID]
	if out.Fields == nil {
		out.Fields = map[string]any{}
	}
	out.Social, err = repo.Social(ctx, r.ID)
	return out, err
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string) (domain.Issue, error) {
	var out domain.Issue
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) (err error) {
		out, err = view(ctx, repo, r.ID, a.Level)
		return err
	})
	return out, err
}

// List returns a space's issues, newest first. Next is the cursor for the
// following page, or zero at the end.
func (s *Service) List(ctx context.Context, m identity.Member, spaceKey string, in domain.ListFilter) (out []domain.Summary, next int64, err error) {
	query, err := in.Query(m)
	if err != nil {
		return nil, 0, err
	}
	limit := query.Limit
	query.Limit++ // one more tells whether there is a following page
	out = []domain.Summary{}
	err = s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		a, err := spaces.Check(ctx, sp, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		query.SpaceID = a.ID
		if in.Parent != "" {
			parent, err := domain.Find(ctx, repo, in.Parent)
			if err != nil {
				return err
			}
			query.ParentID = &parent.ID
		}
		rows, err := repo.List(ctx, query)
		for i, r := range rows {
			if i == limit {
				next = rows[i-1].Number
				break
			}
			out = append(out, r.Summary)
		}
		return err
	})
	return out, next, err
}

func (s *Service) History(ctx context.Context, m identity.Member, key string) ([]domain.HistoryEntry, error) {
	out := []domain.HistoryEntry{}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		rows, err := repo.History(ctx, r.ID)
		out = domain.History(rows)
		return err
	})
	return out, err
}
