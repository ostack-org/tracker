package projects

import (
	"context"

	"github.com/google/uuid"

	issues "app/domain/issues"
	domain "app/domain/projects"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

func (r repository) IsMember(ctx context.Context, user uuid.UUID) (bool, error) {
	return r.q.IsMember(ctx, user)
}

// --- projects ---

func (r repository) ResolveProject(ctx context.Context, ref string) (uuid.UUID, error) {
	id, err := r.q.ResolveProject(ctx, ref)
	return id, db.NotFound(err)
}

func (r repository) Projects(ctx context.Context, f domain.ProjectFilter) ([]domain.ProjectRecord, error) {
	rows, err := r.q.ListProjects(ctx, store.ListProjectsParams{ID: f.ID, Status: f.Status, InitiativeID: f.InitiativeID})
	var out []domain.ProjectRecord
	for _, p := range rows {
		out = append(out, domain.ProjectRecord{
			CreatedBy: p.CreatedBy,
			Fields: domain.ProjectFields{Name: p.Name, Summary: p.Summary, Description: p.DescriptionMd, Color: p.Color, Icon: p.Icon,
				Status: p.Status, Priority: p.Priority, LeadID: p.LeadID, StartDate: p.StartDate, TargetDate: p.TargetDate},
			Project: domain.Project{ID: p.ID, Name: p.Name, Summary: p.Summary, Description: p.DescriptionMd, Color: p.Color, Icon: p.Icon,
				Status: p.Status, Priority: p.Priority, Lead: spaces.PersonOf(p.LeadID, p.LeadName),
				StartDate: issues.Date(p.StartDate), TargetDate: issues.Date(p.TargetDate), Health: health(p.Health),
				Progress:  domain.Progress{Total: p.Total, Started: p.Started, Done: p.Done},
				CreatedAt: p.CreatedAt, UpdatedAt: p.UpdatedAt, CompletedAt: p.CompletedAt},
		})
	}
	return out, err
}

// health is nil until something has been reported.
func health(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func (r repository) CreateProject(ctx context.Context, f domain.ProjectFields) (uuid.UUID, error) {
	return r.q.CreateProject(ctx, store.CreateProjectParams{Name: f.Name, Summary: f.Summary, DescriptionMd: f.Description,
		Color: f.Color, Icon: f.Icon, Status: f.Status, Priority: f.Priority, LeadID: f.LeadID, StartDate: f.StartDate, TargetDate: f.TargetDate})
}

func (r repository) UpdateProject(ctx context.Context, id uuid.UUID, f domain.ProjectFields) error {
	_, err := r.q.UpdateProject(ctx, store.UpdateProjectParams{ID: id, Name: f.Name, Summary: f.Summary, DescriptionMd: f.Description,
		Color: f.Color, Icon: f.Icon, Status: f.Status, Priority: f.Priority, LeadID: f.LeadID, StartDate: f.StartDate, TargetDate: f.TargetDate})
	return err
}

func (r repository) DeleteProject(ctx context.Context, id uuid.UUID) error {
	_, err := r.q.DeleteProject(ctx, id)
	return err
}

func (r repository) Members(ctx context.Context, project uuid.UUID) ([]spaces.Person, error) {
	rows, err := r.q.ProjectMembers(ctx, project)
	var out []spaces.Person
	for _, u := range rows {
		out = append(out, spaces.Person{ID: u.UserID, DisplayName: u.DisplayName})
	}
	return out, err
}

func (r repository) ClearMembers(ctx context.Context, project uuid.UUID) error {
	return r.q.ClearProjectMembers(ctx, project)
}

func (r repository) AddMember(ctx context.Context, project, user uuid.UUID) error {
	return r.q.AddProjectMember(ctx, store.AddProjectMemberParams{ProjectID: project, UserID: user})
}

func (r repository) Spaces(ctx context.Context, project uuid.UUID) ([]domain.SpaceRef, error) {
	rows, err := r.q.ProjectSpaces(ctx, &project)
	var out []domain.SpaceRef
	for _, s := range rows {
		out = append(out, domain.SpaceRef{Key: s.Key, Name: s.Name})
	}
	return out, err
}

func (r repository) Items(ctx context.Context, project uuid.UUID) ([]domain.Item, error) {
	rows, err := r.q.ProjectItems(ctx, &project)
	var out []domain.Item
	for _, i := range rows {
		out = append(out, domain.Item{
			ID: i.ID, Key: i.Key, Space: i.SpaceKey, Title: i.Title, Type: i.TypeName, HierarchyLevel: i.HierarchyLevel,
			Status:   issues.Status{ID: i.StatusID, Name: i.StatusName, Category: i.StatusCategory},
			Priority: i.PriorityName, Assignee: spaces.PersonOf(i.AssigneeID, i.AssigneeName),
			ParentID: i.ParentID, MilestoneID: i.MilestoneID, StartDate: issues.Date(i.StartDate), DueDate: issues.Date(i.DueDate),
		})
	}
	return out, err
}

// --- milestones ---

func (r repository) Milestones(ctx context.Context, projects []uuid.UUID) ([]domain.ProjectMilestone, error) {
	rows, err := r.q.ListMilestones(ctx, projects)
	var out []domain.ProjectMilestone
	for _, m := range rows {
		out = append(out, domain.ProjectMilestone{ProjectID: m.ProjectID, Milestone: domain.Milestone{
			ID: m.ID, Name: m.Name, Description: m.Description, TargetDate: issues.Date(m.TargetDate),
			Progress: domain.Progress{Total: m.Total, Done: m.Done}}})
	}
	return out, err
}

func (r repository) Milestone(ctx context.Context, project, id uuid.UUID) (domain.MilestoneFields, error) {
	m, err := r.q.GetMilestone(ctx, store.GetMilestoneParams{ID: id, ProjectID: project})
	return domain.MilestoneFields{Name: m.Name, Description: m.Description, TargetDate: m.TargetDate}, db.NotFound(err)
}

func (r repository) CreateMilestone(ctx context.Context, project uuid.UUID, f domain.MilestoneFields) (uuid.UUID, error) {
	return r.q.CreateMilestone(ctx, store.CreateMilestoneParams{ProjectID: project, Name: f.Name, Description: f.Description, TargetDate: f.TargetDate})
}

func (r repository) UpdateMilestone(ctx context.Context, project, id uuid.UUID, f domain.MilestoneFields) error {
	_, err := r.q.UpdateMilestone(ctx, store.UpdateMilestoneParams{ID: id, ProjectID: project, Name: f.Name, Description: f.Description, TargetDate: f.TargetDate})
	return err
}

func (r repository) DeleteMilestone(ctx context.Context, project, id uuid.UUID) (bool, error) {
	n, err := r.q.DeleteMilestone(ctx, store.DeleteMilestoneParams{ID: id, ProjectID: project})
	return n > 0, err
}

// --- initiatives ---

func (r repository) ResolveInitiative(ctx context.Context, ref string) (uuid.UUID, error) {
	id, err := r.q.ResolveInitiative(ctx, ref)
	return id, db.NotFound(err)
}

func (r repository) Initiatives(ctx context.Context, f domain.InitiativeFilter) ([]domain.InitiativeRecord, error) {
	rows, err := r.q.ListInitiatives(ctx, store.ListInitiativesParams{ID: f.ID, Status: f.Status})
	var out []domain.InitiativeRecord
	for _, n := range rows {
		out = append(out, domain.InitiativeRecord{
			CreatedBy: n.CreatedBy,
			Fields: domain.InitiativeFields{Name: n.Name, Summary: n.Summary, Description: n.DescriptionMd, Color: n.Color, Icon: n.Icon,
				Status: n.Status, OwnerID: n.OwnerID, TargetDate: n.TargetDate},
			Initiative: domain.Initiative{ID: n.ID, Name: n.Name, Summary: n.Summary, Description: n.DescriptionMd, Color: n.Color, Icon: n.Icon,
				Status: n.Status, Owner: spaces.PersonOf(n.OwnerID, n.OwnerName), TargetDate: issues.Date(n.TargetDate), Health: health(n.Health),
				ProjectsN: n.Projects, Progress: domain.Progress{Total: n.Total, Started: n.Started, Done: n.Done},
				CreatedAt: n.CreatedAt, UpdatedAt: n.UpdatedAt},
		})
	}
	return out, err
}

func (r repository) InitiativesOf(ctx context.Context, projects []uuid.UUID) ([]domain.ProjectRef, error) {
	rows, err := r.q.ProjectInitiatives(ctx, projects)
	var out []domain.ProjectRef
	for _, n := range rows {
		out = append(out, domain.ProjectRef{ProjectID: n.ProjectID, Ref: domain.Ref{ID: n.ID, Name: n.Name, Color: n.Color, Icon: n.Icon}})
	}
	return out, err
}

func (r repository) CreateInitiative(ctx context.Context, f domain.InitiativeFields) (uuid.UUID, error) {
	return r.q.CreateInitiative(ctx, store.CreateInitiativeParams{Name: f.Name, Summary: f.Summary, DescriptionMd: f.Description,
		Color: f.Color, Icon: f.Icon, Status: f.Status, OwnerID: f.OwnerID, TargetDate: f.TargetDate})
}

func (r repository) UpdateInitiative(ctx context.Context, id uuid.UUID, f domain.InitiativeFields) error {
	_, err := r.q.UpdateInitiative(ctx, store.UpdateInitiativeParams{ID: id, Name: f.Name, Summary: f.Summary, DescriptionMd: f.Description,
		Color: f.Color, Icon: f.Icon, Status: f.Status, OwnerID: f.OwnerID, TargetDate: f.TargetDate})
	return err
}

func (r repository) DeleteInitiative(ctx context.Context, id uuid.UUID) error {
	_, err := r.q.DeleteInitiative(ctx, id)
	return err
}

func (r repository) Link(ctx context.Context, project, initiative uuid.UUID) error {
	return r.q.LinkProjectInitiative(ctx, store.LinkProjectInitiativeParams{ProjectID: project, InitiativeID: initiative})
}

func (r repository) ClearInitiatives(ctx context.Context, project uuid.UUID) error {
	return r.q.ClearProjectInitiatives(ctx, project)
}

func (r repository) ClearProjects(ctx context.Context, initiative uuid.UUID) error {
	return r.q.ClearInitiativeProjects(ctx, initiative)
}

// --- updates ---

func (r repository) Updates(ctx context.Context, of domain.Owner) ([]domain.Update, error) {
	rows, err := r.q.ListUpdates(ctx, store.ListUpdatesParams{ProjectID: of.ProjectID, InitiativeID: of.InitiativeID})
	var out []domain.Update
	for _, u := range rows {
		out = append(out, domain.Update{ID: u.ID, Health: u.Health, Body: u.BodyMd,
			Author: spaces.PersonOf(u.AuthorID, u.AuthorName), CreatedAt: u.CreatedAt})
	}
	return out, err
}

func (r repository) UpdateAuthor(ctx context.Context, id uuid.UUID) (*uuid.UUID, error) {
	u, err := r.q.GetUpdate(ctx, id)
	return u.AuthorID, db.NotFound(err)
}

func (r repository) PostUpdate(ctx context.Context, of domain.Owner, u domain.NewUpdate) (uuid.UUID, error) {
	return r.q.CreateUpdate(ctx, store.CreateUpdateParams{ProjectID: of.ProjectID, InitiativeID: of.InitiativeID, Health: u.Health, BodyMd: u.Body})
}

func (r repository) DeleteUpdate(ctx context.Context, id uuid.UUID) error {
	return r.q.DeleteUpdate(ctx, id)
}
