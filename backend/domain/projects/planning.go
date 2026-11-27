// Package projects describes the organization-level planning layer above spaces:
// projects gather work items from any space and have milestones and health
// updates; initiatives group projects. Everyone in the organization can see
// them; members and agents can change them. Work items in private spaces stay
// hidden from people who can't see the space, in lists and in progress.
package projects

import (
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	issues "app/domain/issues"
	spaces "app/domain/spaces"
)

// Ref points at an initiative.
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

// Update is a health report on a project or initiative.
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

// ProjectRecord is a stored project: how it reads, the fields a change starts
// from, and who made it.
type ProjectRecord struct {
	Project   Project
	Fields    ProjectFields
	CreatedBy *uuid.UUID
}

// InitiativeRecord is a stored initiative.
type InitiativeRecord struct {
	Initiative Initiative
	Fields     InitiativeFields
	CreatedBy  *uuid.UUID
}

// View is the project as the member sees it. Deleting is for its lead, its
// creator and org admins.
func (r ProjectRecord) View(m identity.Member) Project {
	p := r.Project
	p.CanDelete = m.IsAdmin() || is(r.CreatedBy, m.UserID) || is(r.Fields.LeadID, m.UserID)
	p.Initiatives, p.Milestones = []Ref{}, []Milestone{}
	return p
}

// View is the initiative as the member sees it. Deleting is for its owner, its
// creator and org admins.
func (r InitiativeRecord) View(m identity.Member) Initiative {
	n := r.Initiative
	n.CanDelete = m.IsAdmin() || is(r.CreatedBy, m.UserID) || is(r.Fields.OwnerID, m.UserID)
	return n
}

// DeletableBy reports whether a member may delete an update: its author or an
// org admin.
func DeletableBy(m identity.Member, author *uuid.UUID) bool {
	return m.IsAdmin() || is(author, m.UserID)
}

func is(a *uuid.UUID, b uuid.UUID) bool { return a != nil && *a == b }
