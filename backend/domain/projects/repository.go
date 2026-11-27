package projects

import (
	"context"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

// ProjectFilter narrows a project list; nil fields match anything.
type ProjectFilter struct {
	ID           *uuid.UUID
	Status       *string
	InitiativeID *uuid.UUID
}

type InitiativeFilter struct {
	ID     *uuid.UUID
	Status *string
}

// Owner is the project or the initiative that updates belong to.
type Owner struct {
	ProjectID    *uuid.UUID
	InitiativeID *uuid.UUID
}

// ProjectMilestone is a milestone with the project it is in.
type ProjectMilestone struct {
	ProjectID uuid.UUID
	Milestone
}

// ProjectRef is an initiative a project belongs to.
type ProjectRef struct {
	ProjectID uuid.UUID
	Ref
}

// Repository stores projects and initiatives for the current tenant user.
// Resolve and the methods that find one thing return apperr.ErrNotFound when
// there is none; ones that report a bool say whether it existed.
type Repository interface {
	People

	// ResolveProject and ResolveInitiative take an id or a name.
	ResolveProject(ctx context.Context, ref string) (uuid.UUID, error)
	Projects(context.Context, ProjectFilter) ([]ProjectRecord, error)
	CreateProject(context.Context, ProjectFields) (uuid.UUID, error)
	UpdateProject(ctx context.Context, id uuid.UUID, fields ProjectFields) error
	DeleteProject(ctx context.Context, id uuid.UUID) error
	Members(ctx context.Context, project uuid.UUID) ([]spaces.Person, error)
	ClearMembers(ctx context.Context, project uuid.UUID) error
	AddMember(ctx context.Context, project, user uuid.UUID) error
	// Spaces are those the project's work items are in.
	Spaces(ctx context.Context, project uuid.UUID) ([]SpaceRef, error)
	Items(ctx context.Context, project uuid.UUID) ([]Item, error)

	Milestones(ctx context.Context, projects []uuid.UUID) ([]ProjectMilestone, error)
	Milestone(ctx context.Context, project, id uuid.UUID) (MilestoneFields, error)
	CreateMilestone(ctx context.Context, project uuid.UUID, fields MilestoneFields) (uuid.UUID, error)
	UpdateMilestone(ctx context.Context, project, id uuid.UUID, fields MilestoneFields) error
	DeleteMilestone(ctx context.Context, project, id uuid.UUID) (bool, error)

	ResolveInitiative(ctx context.Context, ref string) (uuid.UUID, error)
	Initiatives(context.Context, InitiativeFilter) ([]InitiativeRecord, error)
	InitiativesOf(ctx context.Context, projects []uuid.UUID) ([]ProjectRef, error)
	CreateInitiative(context.Context, InitiativeFields) (uuid.UUID, error)
	UpdateInitiative(ctx context.Context, id uuid.UUID, fields InitiativeFields) error
	DeleteInitiative(ctx context.Context, id uuid.UUID) error
	Link(ctx context.Context, project, initiative uuid.UUID) error
	// ClearInitiatives removes a project from every initiative, and
	// ClearProjects empties an initiative.
	ClearInitiatives(ctx context.Context, project uuid.UUID) error
	ClearProjects(ctx context.Context, initiative uuid.UUID) error

	Updates(context.Context, Owner) ([]Update, error)
	UpdateAuthor(ctx context.Context, id uuid.UUID) (*uuid.UUID, error)
	PostUpdate(ctx context.Context, owner Owner, update NewUpdate) (uuid.UUID, error)
	DeleteUpdate(ctx context.Context, id uuid.UUID) error
}
