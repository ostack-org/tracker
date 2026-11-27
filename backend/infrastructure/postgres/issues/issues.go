package issues

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	domain "app/domain/issues"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

func (r repository) IDByKey(ctx context.Context, spaceKey string, number int64, key string) (uuid.UUID, error) {
	id, err := r.q.FindIssue(ctx, store.FindIssueParams{SpaceKey: spaceKey, Number: number, Key: key})
	return id, db.MapError(err)
}

func (r repository) Record(ctx context.Context, id uuid.UUID) (domain.Record, error) {
	i, err := r.q.GetIssue(ctx, id)
	if err != nil {
		return domain.Record{}, db.MapError(err)
	}
	return domain.Record{
		ID: i.ID, Key: i.Key, SpaceID: i.SpaceID, SpaceKey: i.SpaceKey, Title: i.Title, Description: i.DescriptionMd,
		TypeID: i.TypeID, TypeName: i.TypeName, HierarchyLevel: i.HierarchyLevel,
		StatusID: i.StatusID, StatusName: i.StatusName, StatusCategory: i.StatusCategory,
		PriorityID: i.PriorityID, PriorityName: i.PriorityName,
		ResolutionID: i.ResolutionID, ResolutionName: i.ResolutionName,
		AssigneeID: i.AssigneeID, AssigneeName: i.AssigneeName,
		ReporterID: i.ReporterID, ReporterName: i.ReporterName,
		CreatorID: i.CreatorID, CreatorName: i.CreatorName,
		ParentID: i.ParentID, ParentSpaceKey: i.ParentSpaceKey, ParentNumber: i.ParentNumber, ParentTitle: i.ParentTitle,
		StartDate: i.StartDate, DueDate: i.DueDate,
		Version: i.Version, CreatedAt: i.CreatedAt, UpdatedAt: i.UpdatedAt, ResolvedAt: i.ResolvedAt,
	}, nil
}

func (r repository) List(ctx context.Context, f domain.ListQuery) ([]domain.Listed, error) {
	rows, err := r.q.ListIssues(ctx, store.ListIssuesParams{
		SpaceID: f.SpaceID, StatusCategory: f.Category, Status: f.Status, Type: f.Type, Unassigned: f.Unassigned,
		AssigneeID: f.AssigneeID, ParentID: f.ParentID, Before: f.Before, Lim: int32(f.Limit),
	})
	var out []domain.Listed
	for _, i := range rows {
		out = append(out, domain.Listed{Number: i.IssueNumber, Summary: domain.Summary{
			Key: i.Key, Title: i.Title, Type: i.TypeName, Status: i.StatusName, StatusCategory: i.StatusCategory,
			Priority: i.PriorityName, Assignee: spaces.PersonOf(i.AssigneeID, i.AssigneeName), UpdatedAt: &i.UpdatedAt}})
	}
	return out, err
}

func (r repository) Children(ctx context.Context, issue uuid.UUID) ([]domain.Summary, error) {
	rows, err := r.q.ListChildren(ctx, &issue)
	var out []domain.Summary
	for _, k := range rows {
		out = append(out, domain.Summary{Key: k.Key, Title: k.Title, Type: k.TypeName, Status: k.StatusName, StatusCategory: k.StatusCategory})
	}
	return out, err
}

func (r repository) SubtaskIDs(ctx context.Context, issue uuid.UUID) ([]uuid.UUID, error) {
	return r.q.ListSubtaskIDs(ctx, &issue)
}

func (r repository) AllocateNumber(ctx context.Context, space uuid.UUID) (string, int64, error) {
	n, err := r.q.AllocateIssueNumber(ctx, space)
	return n.Key, n.IssueNumber, err
}

func (r repository) Create(ctx context.Context, d domain.Draft) (uuid.UUID, error) {
	return r.q.CreateIssue(ctx, store.CreateIssueParams{
		SpaceID: d.SpaceID, IssueNumber: d.Number, Title: d.Title, DescriptionMd: d.Description, ParentID: d.ParentID,
		TypeID: d.TypeID, StatusID: d.StatusID, PriorityID: d.PriorityID, ReporterID: d.ReporterID,
		AssigneeID: d.AssigneeID, StartDate: d.StartDate, DueDate: d.DueDate,
	})
}

func (r repository) Save(ctx context.Context, d domain.Draft) (bool, error) {
	n, err := r.q.UpdateIssue(ctx, store.UpdateIssueParams{
		ID: d.ID, ExpectedVersion: d.Version, Title: d.Title, DescriptionMd: d.Description, ParentID: d.ParentID,
		TypeID: d.TypeID, PriorityID: d.PriorityID, ReporterID: d.ReporterID, AssigneeID: d.AssigneeID,
		StartDate: d.StartDate, DueDate: d.DueDate,
	})
	return n > 0, err
}

func (r repository) Transition(ctx context.Context, issue, status uuid.UUID, resolution *uuid.UUID, version int32) (bool, error) {
	n, err := r.q.TransitionIssue(ctx, store.TransitionIssueParams{ID: issue, StatusID: status, ResolutionID: resolution, ExpectedVersion: version})
	return n > 0, err
}

func (r repository) Delete(ctx context.Context, issue uuid.UUID) error {
	_, err := r.q.DeleteIssue(ctx, issue)
	return err
}

func (r repository) Move(ctx context.Context, issue, space uuid.UUID, number int64, status uuid.UUID, parent *uuid.UUID) error {
	return r.q.MoveIssue(ctx, store.MoveIssueParams{ID: issue, SpaceID: space, IssueNumber: number, StatusID: status, ParentID: parent})
}

func (r repository) AddAlias(ctx context.Context, key string, issue uuid.UUID) error {
	return r.q.AddIssueAlias(ctx, store.AddIssueAliasParams{Key: key, IssueID: issue})
}

func (r repository) Labels(ctx context.Context, issue uuid.UUID) ([]string, error) {
	return r.q.ListIssueLabels(ctx, issue)
}

func (r repository) LabelsOf(ctx context.Context, issues []uuid.UUID) (map[uuid.UUID][]string, error) {
	rows, err := r.q.LabelsForIssues(ctx, issues)
	out := map[uuid.UUID][]string{}
	for _, l := range rows {
		out[l.IssueID] = append(out[l.IssueID], l.Name)
	}
	return out, err
}

func (r repository) SetLabels(ctx context.Context, issue uuid.UUID, labels []string) error {
	if err := r.q.ClearIssueLabels(ctx, issue); err != nil {
		return err
	}
	for _, l := range labels {
		id, err := r.q.EnsureLabel(ctx, l)
		if err != nil {
			return err
		}
		if err := r.q.AddIssueLabel(ctx, store.AddIssueLabelParams{IssueID: issue, LabelID: id}); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) CanSee(ctx context.Context, space, user uuid.UUID) (bool, error) {
	return r.q.UserCanSeeSpace(ctx, store.UserCanSeeSpaceParams{SpaceID: space, UserID: user})
}

func (r repository) RecordChanges(ctx context.Context, issue uuid.UUID, changes []domain.Change) error {
	group, err := r.q.CreateChangeGroup(ctx, issue)
	if err != nil {
		return err
	}
	for i, c := range changes {
		if err := r.q.AddChangeItem(ctx, store.AddChangeItemParams{GroupID: group, Position: int32(i), FieldName: c.Field,
			FromID: domain.Blank(c.FromID), FromText: domain.Blank(c.From), ToID: domain.Blank(c.ToID), ToText: domain.Blank(c.To)}); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) History(ctx context.Context, issue uuid.UUID) ([]domain.HistoryRow, error) {
	rows, err := r.q.ListChanges(ctx, issue)
	var out []domain.HistoryRow
	for _, c := range rows {
		out = append(out, domain.HistoryRow{Group: c.ID, At: c.CreatedAt, Actor: spaces.PersonOf(c.ActorID, c.ActorName),
			HistoryItem: domain.HistoryItem{Field: c.FieldName, From: deref(c.FromText), To: deref(c.ToText),
				FromID: deref(c.FromID), ToID: deref(c.ToID)}})
	}
	return out, err
}

func (r repository) Publish(ctx context.Context, e domain.Event) error {
	payload, err := json.Marshal(e.Payload)
	if err != nil {
		return err
	}
	return r.q.AddEvent(ctx, store.AddEventParams{SpaceID: &e.SpaceID, Type: e.Type, EntityID: e.IssueID, Payload: payload})
}

func (r repository) ClaimIdempotencyKey(ctx context.Context, key, requestHash string) (domain.IdempotencyClaim, error) {
	k, err := r.q.ClaimIdempotencyKey(ctx, store.ClaimIdempotencyKeyParams{Key: key, RequestHash: requestHash})
	return domain.IdempotencyClaim{Fresh: k.Fresh, RequestHash: k.RequestHash, ResourceID: k.ResourceID}, err
}

func (r repository) SetIdempotencyResource(ctx context.Context, key string, issue uuid.UUID) error {
	return r.q.SetIdempotencyResource(ctx, store.SetIdempotencyResourceParams{Key: key, ResourceID: &issue})
}

// --- workflows ---

func (r repository) Workflow(ctx context.Context, space, issueType uuid.UUID) (uuid.UUID, error) {
	return r.q.IssueWorkflow(ctx, store.IssueWorkflowParams{SpaceID: space, TypeID: issueType})
}

func (r repository) InitialStatus(ctx context.Context, workflow uuid.UUID) (uuid.UUID, error) {
	id, err := r.q.InitialStatus(ctx, workflow)
	return id, db.MapError(err)
}

func (r repository) Transitions(ctx context.Context, workflow, from, space uuid.UUID) ([]domain.Transition, error) {
	rows, err := r.q.ListTransitions(ctx, store.ListTransitionsParams{WorkflowID: workflow, StatusID: from, SpaceID: space})
	out := []domain.Transition{}
	for _, t := range rows {
		out = append(out, domain.Transition{ID: t.ID, Name: t.Name,
			ToStatus: domain.Status{ID: t.ToStatusID, Name: t.ToStatusName, Category: t.ToStatusCategory}})
	}
	return out, err
}

func (r repository) HasStatus(ctx context.Context, workflow, status uuid.UUID) (bool, error) {
	return r.q.StatusInWorkflow(ctx, store.StatusInWorkflowParams{WorkflowID: workflow, StatusID: status})
}

// --- projects ---

func (r repository) Placement(ctx context.Context, issue uuid.UUID) (domain.Placement, error) {
	p, err := r.q.IssueProject(ctx, issue)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Placement{}, nil
	}
	if err != nil {
		return domain.Placement{}, err
	}
	out := domain.Placement{Project: &domain.ProjectRef{ID: p.ProjectID, Name: p.ProjectName, Color: p.ProjectColor, Icon: p.ProjectIcon}}
	if p.MilestoneID != nil {
		out.Milestone = &domain.Ref{ID: *p.MilestoneID, Name: deref(p.MilestoneName)}
	}
	return out, nil
}

func (r repository) ResolveProject(ctx context.Context, ref string) (domain.Ref, error) {
	p, err := r.q.ResolveProjectRef(ctx, ref)
	return domain.Ref{ID: p.ID, Name: p.Name}, db.MapError(err)
}

func (r repository) ResolveMilestone(ctx context.Context, project uuid.UUID, ref string) (domain.Ref, error) {
	m, err := r.q.ResolveMilestoneRef(ctx, store.ResolveMilestoneRefParams{ProjectID: project, Ref: ref})
	return domain.Ref{ID: m.ID, Name: m.Name}, db.MapError(err)
}

func (r repository) SetProject(ctx context.Context, issue uuid.UUID, project, old *uuid.UUID) error {
	return r.q.SetProjectTree(ctx, store.SetProjectTreeParams{ID: issue, ProjectID: project, OldProject: old})
}

func (r repository) SetMilestone(ctx context.Context, issue uuid.UUID, project, milestone, old *uuid.UUID) error {
	return r.q.SetMilestoneTree(ctx, store.SetMilestoneTreeParams{ID: issue, ProjectID: project, MilestoneID: milestone, OldMilestone: old})
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
