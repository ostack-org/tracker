// Package projects keeps the organization-level planning layer above spaces:
// projects gather work items from any space and have milestones and health
// updates; initiatives group projects. Everyone in the organization can see
// them; members and agents can change them. Work items in private spaces stay
// hidden from people who can't see the space, in lists and in progress.
package projects

import (
	"context"
	"errors"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/identity"
	"app/issues"
	"app/platform/apperr"
	"app/platform/db"
	"app/platform/db/store"
	"app/spaces"
)

var (
	ProjectStatuses    = []string{"backlog", "planned", "in_progress", "paused", "completed", "canceled"}
	InitiativeStatuses = []string{"planned", "active", "completed"}
	Healths            = []string{"on_track", "at_risk", "off_track"}
	Icons              = []string{"box", "rocket", "target", "flag", "zap", "layers", "compass", "star", "heart", "globe", "shield", "sparkles"}
	colorRE            = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

type Ref struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Color string    `json:"color"`
	Icon  string    `json:"icon"`
}

// Progress counts work items by status category. Containers whose children
// are in the same project (epics with stories) are left out.
type Progress struct {
	Total   int64 `json:"total"`
	Started int64 `json:"started"`
	Done    int64 `json:"done"`
}

type Milestone struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	TargetDate  *string   `json:"target_date"`
	Progress    Progress  `json:"progress"`
}

type Update struct {
	ID        uuid.UUID      `json:"id"`
	Health    string         `json:"health"`
	Body      string         `json:"body"`
	Author    *spaces.Person `json:"author"`
	CreatedAt time.Time      `json:"created_at"`
	CanDelete bool           `json:"can_delete"`
}

type SpaceRef struct {
	Key  string `json:"key"`
	Name string `json:"name"`
}

type Project struct {
	ID          uuid.UUID      `json:"id"`
	Name        string         `json:"name"`
	Summary     *string        `json:"summary"`
	Description *string        `json:"description"`
	Color       string         `json:"color"`
	Icon        string         `json:"icon"`
	Status      string         `json:"status"`
	Priority    int16          `json:"priority"` // 0 none, 1 urgent, 2 high, 3 medium, 4 low
	Lead        *spaces.Person `json:"lead"`
	StartDate   *string        `json:"start_date"`
	TargetDate  *string        `json:"target_date"`
	Health      *string        `json:"health"` // from the latest update
	Progress    Progress       `json:"progress"`
	Initiatives []Ref          `json:"initiatives"`
	Milestones  []Milestone    `json:"milestones"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	CompletedAt *time.Time     `json:"completed_at"`
	CanDelete   bool           `json:"can_delete"`
	// Only on a single project.
	Members []spaces.Person `json:"members,omitempty"`
	Spaces  []SpaceRef      `json:"spaces,omitempty"`
	Latest  *Update         `json:"latest_update,omitempty"`
}

// Item is a work item in a project; parent links make the tree.
type Item struct {
	ID             uuid.UUID      `json:"id"`
	Key            string         `json:"key"`
	Space          string         `json:"space"`
	Title          string         `json:"title"`
	Type           string         `json:"type"`
	HierarchyLevel int32          `json:"hierarchy_level"`
	Status         issues.Status  `json:"status"`
	Priority       *string        `json:"priority"`
	Assignee       *spaces.Person `json:"assignee"`
	ParentID       *uuid.UUID     `json:"parent_id"`
	MilestoneID    *uuid.UUID     `json:"milestone_id"`
	StartDate      *string        `json:"start_date"`
	DueDate        *string        `json:"due_date"`
}

type Initiative struct {
	ID          uuid.UUID      `json:"id"`
	Name        string         `json:"name"`
	Summary     *string        `json:"summary"`
	Description *string        `json:"description"`
	Color       string         `json:"color"`
	Icon        string         `json:"icon"`
	Status      string         `json:"status"`
	Owner       *spaces.Person `json:"owner"`
	TargetDate  *string        `json:"target_date"`
	Health      *string        `json:"health"`
	ProjectsN   int64          `json:"project_count"`
	Progress    Progress       `json:"progress"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	CanDelete   bool           `json:"can_delete"`
	// Only on a single initiative.
	Projects []Project `json:"projects,omitempty"`
	Latest   *Update   `json:"latest_update,omitempty"`
}

type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(*store.Queries) error) error {
	return db.InTenant(ctx, s.pool, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		err := fn(q)
		if errors.Is(err, pgx.ErrNoRows) {
			err = apperr.ErrNotFound
		}
		if err != nil && strings.Contains(err.Error(), "23505") {
			err = apperr.ConflictError("that name is already taken")
		}
		return apperr.DBErr(err)
	})
}

// canWrite: guests and placeholders only read.
func canWrite(m identity.Member) error {
	if m.Role == "guest" || m.Role == "placeholder" {
		return apperr.ErrForbidden
	}
	return nil
}

func person(id *uuid.UUID, name *string) *spaces.Person {
	if id == nil {
		return nil
	}
	p := &spaces.Person{ID: *id}
	if name != nil {
		p.DisplayName = *name
	}
	return p
}

func date(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.Format("2006-01-02")
	return &s
}

func health(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func parseDate(v issues.Opt[string], field string, cur *time.Time) (*time.Time, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null || v.V == "" {
		return nil, nil
	}
	t, err := time.Parse("2006-01-02", v.V)
	if err != nil {
		return nil, apperr.InvalidError(field + " must be YYYY-MM-DD")
	}
	return &t, nil
}

func text(v issues.Opt[string], cur *string, field string, max int) (*string, error) {
	if !v.Set {
		return cur, nil
	}
	t := strings.TrimSpace(v.V)
	if v.Null || t == "" {
		return nil, nil
	}
	if utf8.RuneCountInString(t) > max {
		return nil, apperr.InvalidError(field + " must be at most " + strconv.Itoa(max) + " characters")
	}
	return &t, nil
}

func name(v issues.Opt[string], cur string) (string, error) {
	if !v.Set {
		return cur, nil
	}
	t := strings.TrimSpace(v.V)
	if v.Null || t == "" || utf8.RuneCountInString(t) > 100 {
		return "", apperr.InvalidError("name must be 1-100 characters")
	}
	return t, nil
}

func pick(v issues.Opt[string], cur string, allowed []string, field string) (string, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null || !slices.Contains(allowed, v.V) {
		return "", apperr.InvalidError(field + " must be one of " + strings.Join(allowed, ", "))
	}
	return v.V, nil
}

func user(ctx context.Context, q *store.Queries, v issues.Opt[uuid.UUID], cur *uuid.UUID) (*uuid.UUID, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null {
		return nil, nil
	}
	ok, err := q.IsMember(ctx, v.V)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, apperr.InvalidError("that person isn't in this organization")
	}
	return &v.V, nil
}

func style(color, icon issues.Opt[string], c, i string) (string, string, error) {
	if color.Set {
		if color.Null || !colorRE.MatchString(color.V) {
			return "", "", apperr.InvalidError("color must be #RRGGBB")
		}
		c = color.V
	}
	if icon.Set {
		if icon.Null || !slices.Contains(Icons, icon.V) {
			return "", "", apperr.InvalidError("icon must be one of " + strings.Join(Icons, ", "))
		}
		i = icon.V
	}
	return c, i, nil
}

// --- projects ---

type ProjectInput struct {
	Name        issues.Opt[string]    `json:"name"`
	Summary     issues.Opt[string]    `json:"summary"`
	Description issues.Opt[string]    `json:"description"`
	Color       issues.Opt[string]    `json:"color"`
	Icon        issues.Opt[string]    `json:"icon"`
	Status      issues.Opt[string]    `json:"status"`
	Priority    issues.Opt[int16]     `json:"priority"`
	LeadID      issues.Opt[uuid.UUID] `json:"lead_id"`
	StartDate   issues.Opt[string]    `json:"start_date"`
	TargetDate  issues.Opt[string]    `json:"target_date"`
	Initiatives *[]string             `json:"initiatives"` // ids or names; the full list
	MemberIDs   *[]uuid.UUID          `json:"member_ids"`  // the full list
}

type ListInput struct {
	Status     string
	Initiative string
}

func (s *Service) ListProjects(ctx context.Context, m identity.Member, in ListInput) ([]Project, error) {
	var out []Project
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p := store.ListProjectsParams{}
		if in.Status != "" {
			p.Status = &in.Status
		}
		if in.Initiative != "" {
			id, err := q.ResolveInitiative(ctx, in.Initiative)
			if err != nil {
				return err
			}
			p.InitiativeID = &id
		}
		var err error
		out, err = listProjects(ctx, q, m, p)
		return err
	})
	return out, err
}

func listProjects(ctx context.Context, q *store.Queries, m identity.Member, p store.ListProjectsParams) ([]Project, error) {
	rows, err := q.ListProjects(ctx, p)
	if err != nil {
		return nil, err
	}
	out := make([]Project, 0, len(rows))
	ids := make([]uuid.UUID, len(rows))
	at := map[uuid.UUID]int{}
	for i, r := range rows {
		ids[i], at[r.ID] = r.ID, i
		out = append(out, Project{
			ID: r.ID, Name: r.Name, Summary: r.Summary, Description: r.DescriptionMd, Color: r.Color, Icon: r.Icon,
			Status: r.Status, Priority: r.Priority, Lead: person(r.LeadID, r.LeadName),
			StartDate: date(r.StartDate), TargetDate: date(r.TargetDate), Health: health(r.Health),
			Progress: Progress{r.Total, r.Started, r.Done}, Initiatives: []Ref{}, Milestones: []Milestone{},
			CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, CompletedAt: r.CompletedAt,
			CanDelete: m.IsAdmin() || eq(r.CreatedBy, m.UserID) || eq(r.LeadID, m.UserID),
		})
	}
	if len(ids) == 0 {
		return out, nil
	}
	inits, err := q.ProjectInitiatives(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, r := range inits {
		out[at[r.ProjectID]].Initiatives = append(out[at[r.ProjectID]].Initiatives, Ref{r.ID, r.Name, r.Color, r.Icon})
	}
	ms, err := q.ListMilestones(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, r := range ms {
		out[at[r.ProjectID]].Milestones = append(out[at[r.ProjectID]].Milestones,
			Milestone{r.ID, r.Name, r.Description, date(r.TargetDate), Progress{Total: r.Total, Done: r.Done}})
	}
	return out, nil
}

func eq(a *uuid.UUID, b uuid.UUID) bool { return a != nil && *a == b }

func getProject(ctx context.Context, q *store.Queries, m identity.Member, id uuid.UUID) (Project, error) {
	ps, err := listProjects(ctx, q, m, store.ListProjectsParams{ID: &id})
	if err != nil {
		return Project{}, err
	}
	if len(ps) == 0 {
		return Project{}, apperr.ErrNotFound
	}
	p := ps[0]
	mem, err := q.ProjectMembers(ctx, id)
	if err != nil {
		return p, err
	}
	p.Members = []spaces.Person{}
	for _, r := range mem {
		p.Members = append(p.Members, spaces.Person{ID: r.UserID, DisplayName: r.DisplayName})
	}
	sp, err := q.ProjectSpaces(ctx, &id)
	if err != nil {
		return p, err
	}
	p.Spaces = []SpaceRef{}
	for _, r := range sp {
		p.Spaces = append(p.Spaces, SpaceRef{r.Key, r.Name})
	}
	ups, err := listUpdates(ctx, q, m, &id, nil)
	if len(ups) > 0 {
		p.Latest = &ups[0]
	}
	return p, err
}

func resolveProject(ctx context.Context, q *store.Queries, ref string) (uuid.UUID, error) {
	return q.ResolveProject(ctx, ref)
}

func (s *Service) GetProject(ctx context.Context, m identity.Member, ref string) (Project, error) {
	var out Project
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		out, err = getProject(ctx, q, m, id)
		return err
	})
	return out, err
}

// applyProject fills params from the input on top of the current values.
func applyProject(ctx context.Context, q *store.Queries, in ProjectInput, p *store.UpdateProjectParams) error {
	var err error
	if p.Name, err = name(in.Name, p.Name); err != nil {
		return err
	}
	if p.Summary, err = text(in.Summary, p.Summary, "summary", 255); err != nil {
		return err
	}
	if p.DescriptionMd, err = text(in.Description, p.DescriptionMd, "description", 100000); err != nil {
		return err
	}
	if p.Color, p.Icon, err = style(in.Color, in.Icon, p.Color, p.Icon); err != nil {
		return err
	}
	if p.Status, err = pick(in.Status, p.Status, ProjectStatuses, "status"); err != nil {
		return err
	}
	if in.Priority.Set {
		if in.Priority.Null {
			p.Priority = 0
		} else if in.Priority.V < 0 || in.Priority.V > 4 {
			return apperr.InvalidError("priority must be 0 (none) to 4 (low)")
		} else {
			p.Priority = in.Priority.V
		}
	}
	if p.LeadID, err = user(ctx, q, in.LeadID, p.LeadID); err != nil {
		return err
	}
	if p.StartDate, err = parseDate(in.StartDate, "start_date", p.StartDate); err != nil {
		return err
	}
	if p.TargetDate, err = parseDate(in.TargetDate, "target_date", p.TargetDate); err != nil {
		return err
	}
	if p.StartDate != nil && p.TargetDate != nil && p.TargetDate.Before(*p.StartDate) {
		return apperr.InvalidError("the target date can't be before the start date")
	}
	return nil
}

func links(ctx context.Context, q *store.Queries, id uuid.UUID, in ProjectInput) error {
	if in.Initiatives != nil {
		if err := q.ClearProjectInitiatives(ctx, id); err != nil {
			return err
		}
		for _, ref := range *in.Initiatives {
			n, err := q.ResolveInitiative(ctx, ref)
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.InvalidError("unknown initiative " + strconv.Quote(ref))
			}
			if err != nil {
				return err
			}
			if err := q.LinkProjectInitiative(ctx, store.LinkProjectInitiativeParams{ProjectID: id, InitiativeID: n}); err != nil {
				return err
			}
		}
	}
	if in.MemberIDs != nil {
		if err := q.ClearProjectMembers(ctx, id); err != nil {
			return err
		}
		for _, u := range *in.MemberIDs {
			if _, err := user(ctx, q, issues.Opt[uuid.UUID]{Set: true, V: u}, nil); err != nil {
				return err
			}
			if err := q.AddProjectMember(ctx, store.AddProjectMemberParams{ProjectID: id, UserID: u}); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *Service) CreateProject(ctx context.Context, m identity.Member, in ProjectInput) (Project, error) {
	var out Project
	if err := canWrite(m); err != nil {
		return out, err
	}
	if !in.Name.Set {
		return out, apperr.InvalidError("name must be 1-100 characters")
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p := store.UpdateProjectParams{Color: "#3b7be0", Icon: "box", Status: "planned", LeadID: &m.UserID}
		if err := applyProject(ctx, q, in, &p); err != nil {
			return err
		}
		id, err := q.CreateProject(ctx, store.CreateProjectParams{Name: p.Name, Summary: p.Summary, DescriptionMd: p.DescriptionMd,
			Color: p.Color, Icon: p.Icon, Status: p.Status, Priority: p.Priority, LeadID: p.LeadID, StartDate: p.StartDate, TargetDate: p.TargetDate})
		if err != nil {
			return err
		}
		if in.MemberIDs == nil && p.LeadID != nil {
			in.MemberIDs = &[]uuid.UUID{*p.LeadID}
		}
		if err := links(ctx, q, id, in); err != nil {
			return err
		}
		out, err = getProject(ctx, q, m, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateProject(ctx context.Context, m identity.Member, ref string, in ProjectInput) (Project, error) {
	var out Project
	if err := canWrite(m); err != nil {
		return out, err
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		rows, err := q.ListProjects(ctx, store.ListProjectsParams{ID: &id})
		if err != nil || len(rows) == 0 {
			return errors.Join(err, apperr.ErrNotFound)
		}
		r := rows[0]
		p := store.UpdateProjectParams{ID: id, Name: r.Name, Summary: r.Summary, DescriptionMd: r.DescriptionMd, Color: r.Color, Icon: r.Icon,
			Status: r.Status, Priority: r.Priority, LeadID: r.LeadID, StartDate: r.StartDate, TargetDate: r.TargetDate}
		if err := applyProject(ctx, q, in, &p); err != nil {
			return err
		}
		if _, err := q.UpdateProject(ctx, p); err != nil {
			return err
		}
		if err := links(ctx, q, id, in); err != nil {
			return err
		}
		out, err = getProject(ctx, q, m, id)
		return err
	})
	return out, err
}

// DeleteProject is for its lead, its creator and org admins. Its work items
// stay in their spaces.
func (s *Service) DeleteProject(ctx context.Context, m identity.Member, ref string) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		id, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		ps, err := listProjects(ctx, q, m, store.ListProjectsParams{ID: &id})
		if err != nil || len(ps) == 0 {
			return errors.Join(err, apperr.ErrNotFound)
		}
		if !ps[0].CanDelete {
			return apperr.ErrForbidden
		}
		_, err = q.DeleteProject(ctx, id)
		return err
	})
}

func (s *Service) Items(ctx context.Context, m identity.Member, ref string) ([]Item, error) {
	out := []Item{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		rows, err := q.ProjectItems(ctx, &id)
		for _, r := range rows {
			out = append(out, Item{
				ID: r.ID, Key: r.Key, Space: r.SpaceKey, Title: r.Title, Type: r.TypeName, HierarchyLevel: r.HierarchyLevel,
				Status:   issues.Status{ID: r.StatusID, Name: r.StatusName, Category: r.StatusCategory},
				Priority: r.PriorityName, Assignee: person(r.AssigneeID, r.AssigneeName),
				ParentID: r.ParentID, MilestoneID: r.MilestoneID, StartDate: date(r.StartDate), DueDate: date(r.DueDate),
			})
		}
		return err
	})
	return out, err
}

// --- milestones ---

type MilestoneInput struct {
	Name        issues.Opt[string] `json:"name"`
	Description issues.Opt[string] `json:"description"`
	TargetDate  issues.Opt[string] `json:"target_date"`
}

func (s *Service) SaveMilestone(ctx context.Context, m identity.Member, ref string, mid *uuid.UUID, in MilestoneInput) (Milestone, error) {
	var out Milestone
	if err := canWrite(m); err != nil {
		return out, err
	}
	if mid == nil && !in.Name.Set {
		return out, apperr.InvalidError("name must be 1-100 characters")
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		pid, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		p := store.UpdateMilestoneParams{ProjectID: pid}
		if mid != nil {
			cur, err := q.GetMilestone(ctx, store.GetMilestoneParams{ID: *mid, ProjectID: pid})
			if err != nil {
				return err
			}
			p = store.UpdateMilestoneParams{ID: cur.ID, ProjectID: pid, Name: cur.Name, Description: cur.Description, TargetDate: cur.TargetDate}
		}
		if p.Name, err = name(in.Name, p.Name); err != nil {
			return err
		}
		if p.Description, err = text(in.Description, p.Description, "description", 500); err != nil {
			return err
		}
		if p.TargetDate, err = parseDate(in.TargetDate, "target_date", p.TargetDate); err != nil {
			return err
		}
		if mid == nil {
			if p.ID, err = q.CreateMilestone(ctx, store.CreateMilestoneParams{ProjectID: pid, Name: p.Name, Description: p.Description, TargetDate: p.TargetDate}); err != nil {
				return err
			}
		} else if _, err := q.UpdateMilestone(ctx, p); err != nil {
			return err
		}
		out = Milestone{ID: p.ID, Name: p.Name, Description: p.Description, TargetDate: date(p.TargetDate)}
		return nil
	})
	return out, err
}

func (s *Service) DeleteMilestone(ctx context.Context, m identity.Member, ref string, mid uuid.UUID) error {
	if err := canWrite(m); err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		pid, err := resolveProject(ctx, q, ref)
		if err != nil {
			return err
		}
		n, err := q.DeleteMilestone(ctx, store.DeleteMilestoneParams{ID: mid, ProjectID: pid})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

// --- updates ---

type UpdateInput struct {
	Health string `json:"health"`
	Body   string `json:"body"`
}

func listUpdates(ctx context.Context, q *store.Queries, m identity.Member, project, initiative *uuid.UUID) ([]Update, error) {
	rows, err := q.ListUpdates(ctx, store.ListUpdatesParams{ProjectID: project, InitiativeID: initiative})
	out := make([]Update, 0, len(rows))
	for _, r := range rows {
		out = append(out, Update{r.ID, r.Health, r.BodyMd, person(r.AuthorID, r.AuthorName), r.CreatedAt, m.IsAdmin() || eq(r.AuthorID, m.UserID)})
	}
	return out, err
}

// owner resolves "projects/{ref}" or "initiatives/{ref}" to ids.
func owner(ctx context.Context, q *store.Queries, kind, ref string) (*uuid.UUID, *uuid.UUID, error) {
	if kind == "project" {
		id, err := q.ResolveProject(ctx, ref)
		return &id, nil, err
	}
	id, err := q.ResolveInitiative(ctx, ref)
	return nil, &id, err
}

func (s *Service) Updates(ctx context.Context, m identity.Member, kind, ref string) ([]Update, error) {
	var out []Update
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p, i, err := owner(ctx, q, kind, ref)
		if err != nil {
			return err
		}
		out, err = listUpdates(ctx, q, m, p, i)
		return err
	})
	return out, err
}

func (s *Service) PostUpdate(ctx context.Context, m identity.Member, kind, ref string, in UpdateInput) (Update, error) {
	var out Update
	if err := canWrite(m); err != nil {
		return out, err
	}
	if !slices.Contains(Healths, in.Health) {
		return out, apperr.InvalidError("health must be one of " + strings.Join(Healths, ", "))
	}
	if len(in.Body) > 100000 {
		return out, apperr.InvalidError("the update is too long")
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p, i, err := owner(ctx, q, kind, ref)
		if err != nil {
			return err
		}
		id, err := q.CreateUpdate(ctx, store.CreateUpdateParams{ProjectID: p, InitiativeID: i, Health: in.Health, BodyMd: strings.TrimSpace(in.Body)})
		if err != nil {
			return err
		}
		ups, err := listUpdates(ctx, q, m, p, i)
		for _, u := range ups {
			if u.ID == id {
				out = u
			}
		}
		return err
	})
	return out, err
}

func (s *Service) DeleteUpdate(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		u, err := q.GetUpdate(ctx, id)
		if err != nil {
			return err
		}
		if !m.IsAdmin() && !eq(u.AuthorID, m.UserID) {
			return apperr.ErrForbidden
		}
		return q.DeleteUpdate(ctx, id)
	})
}

// --- initiatives ---

type InitiativeInput struct {
	Name        issues.Opt[string]    `json:"name"`
	Summary     issues.Opt[string]    `json:"summary"`
	Description issues.Opt[string]    `json:"description"`
	Color       issues.Opt[string]    `json:"color"`
	Icon        issues.Opt[string]    `json:"icon"`
	Status      issues.Opt[string]    `json:"status"`
	OwnerID     issues.Opt[uuid.UUID] `json:"owner_id"`
	TargetDate  issues.Opt[string]    `json:"target_date"`
	Projects    *[]string             `json:"projects"` // ids or names; the full list
}

func listInitiatives(ctx context.Context, q *store.Queries, m identity.Member, p store.ListInitiativesParams) ([]Initiative, error) {
	rows, err := q.ListInitiatives(ctx, p)
	out := make([]Initiative, 0, len(rows))
	for _, r := range rows {
		out = append(out, Initiative{
			ID: r.ID, Name: r.Name, Summary: r.Summary, Description: r.DescriptionMd, Color: r.Color, Icon: r.Icon,
			Status: r.Status, Owner: person(r.OwnerID, r.OwnerName), TargetDate: date(r.TargetDate), Health: health(r.Health),
			ProjectsN: r.Projects, Progress: Progress{r.Total, r.Started, r.Done}, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
			CanDelete: m.IsAdmin() || eq(r.CreatedBy, m.UserID) || eq(r.OwnerID, m.UserID),
		})
	}
	return out, err
}

func (s *Service) ListInitiatives(ctx context.Context, m identity.Member, status string) ([]Initiative, error) {
	var out []Initiative
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p := store.ListInitiativesParams{}
		if status != "" {
			p.Status = &status
		}
		var err error
		out, err = listInitiatives(ctx, q, m, p)
		return err
	})
	return out, err
}

func getInitiative(ctx context.Context, q *store.Queries, m identity.Member, id uuid.UUID) (Initiative, error) {
	ns, err := listInitiatives(ctx, q, m, store.ListInitiativesParams{ID: &id})
	if err != nil {
		return Initiative{}, err
	}
	if len(ns) == 0 {
		return Initiative{}, apperr.ErrNotFound
	}
	n := ns[0]
	if n.Projects, err = listProjects(ctx, q, m, store.ListProjectsParams{InitiativeID: &id}); err != nil {
		return n, err
	}
	ups, err := listUpdates(ctx, q, m, nil, &id)
	if len(ups) > 0 {
		n.Latest = &ups[0]
	}
	return n, err
}

func (s *Service) GetInitiative(ctx context.Context, m identity.Member, ref string) (Initiative, error) {
	var out Initiative
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := q.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		out, err = getInitiative(ctx, q, m, id)
		return err
	})
	return out, err
}

func applyInitiative(ctx context.Context, q *store.Queries, in InitiativeInput, p *store.UpdateInitiativeParams) error {
	var err error
	if p.Name, err = name(in.Name, p.Name); err != nil {
		return err
	}
	if p.Summary, err = text(in.Summary, p.Summary, "summary", 255); err != nil {
		return err
	}
	if p.DescriptionMd, err = text(in.Description, p.DescriptionMd, "description", 100000); err != nil {
		return err
	}
	if p.Color, p.Icon, err = style(in.Color, in.Icon, p.Color, p.Icon); err != nil {
		return err
	}
	if p.Status, err = pick(in.Status, p.Status, InitiativeStatuses, "status"); err != nil {
		return err
	}
	if p.OwnerID, err = user(ctx, q, in.OwnerID, p.OwnerID); err != nil {
		return err
	}
	p.TargetDate, err = parseDate(in.TargetDate, "target_date", p.TargetDate)
	return err
}

func linkProjects(ctx context.Context, q *store.Queries, id uuid.UUID, refs *[]string) error {
	if refs == nil {
		return nil
	}
	if err := q.ClearInitiativeProjects(ctx, id); err != nil {
		return err
	}
	for _, ref := range *refs {
		p, err := q.ResolveProject(ctx, ref)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.InvalidError("unknown project " + strconv.Quote(ref))
		}
		if err != nil {
			return err
		}
		if err := q.LinkProjectInitiative(ctx, store.LinkProjectInitiativeParams{ProjectID: p, InitiativeID: id}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) CreateInitiative(ctx context.Context, m identity.Member, in InitiativeInput) (Initiative, error) {
	var out Initiative
	if err := canWrite(m); err != nil {
		return out, err
	}
	if !in.Name.Set {
		return out, apperr.InvalidError("name must be 1-100 characters")
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		p := store.UpdateInitiativeParams{Color: "#8b5cf6", Icon: "target", Status: "planned", OwnerID: &m.UserID}
		if err := applyInitiative(ctx, q, in, &p); err != nil {
			return err
		}
		id, err := q.CreateInitiative(ctx, store.CreateInitiativeParams{Name: p.Name, Summary: p.Summary, DescriptionMd: p.DescriptionMd,
			Color: p.Color, Icon: p.Icon, Status: p.Status, OwnerID: p.OwnerID, TargetDate: p.TargetDate})
		if err != nil {
			return err
		}
		if err := linkProjects(ctx, q, id, in.Projects); err != nil {
			return err
		}
		out, err = getInitiative(ctx, q, m, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateInitiative(ctx context.Context, m identity.Member, ref string, in InitiativeInput) (Initiative, error) {
	var out Initiative
	if err := canWrite(m); err != nil {
		return out, err
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := q.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		rows, err := q.ListInitiatives(ctx, store.ListInitiativesParams{ID: &id})
		if err != nil || len(rows) == 0 {
			return errors.Join(err, apperr.ErrNotFound)
		}
		r := rows[0]
		p := store.UpdateInitiativeParams{ID: id, Name: r.Name, Summary: r.Summary, DescriptionMd: r.DescriptionMd, Color: r.Color, Icon: r.Icon,
			Status: r.Status, OwnerID: r.OwnerID, TargetDate: r.TargetDate}
		if err := applyInitiative(ctx, q, in, &p); err != nil {
			return err
		}
		if _, err := q.UpdateInitiative(ctx, p); err != nil {
			return err
		}
		if err := linkProjects(ctx, q, id, in.Projects); err != nil {
			return err
		}
		out, err = getInitiative(ctx, q, m, id)
		return err
	})
	return out, err
}

// DeleteInitiative is for its owner, its creator and org admins. Its
// projects stay.
func (s *Service) DeleteInitiative(ctx context.Context, m identity.Member, ref string) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		id, err := q.ResolveInitiative(ctx, ref)
		if err != nil {
			return err
		}
		ns, err := listInitiatives(ctx, q, m, store.ListInitiativesParams{ID: &id})
		if err != nil || len(ns) == 0 {
			return errors.Join(err, apperr.ErrNotFound)
		}
		if !ns[0].CanDelete {
			return apperr.ErrForbidden
		}
		_, err = q.DeleteInitiative(ctx, id)
		return err
	})
}
