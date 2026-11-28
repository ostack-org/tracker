package issues

import (
	"context"
	"io"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

// The repositories below work for the current tenant user. A method that finds
// one thing returns apperr.ErrNotFound when there is none; one that reports a
// bool says whether it changed anything.

// Issues stores issues, what hangs off them and what happens to them.
type Issues interface {
	Finder
	List(context.Context, ListQuery) ([]Listed, error)
	Children(ctx context.Context, issue uuid.UUID) ([]Summary, error)
	SubtaskIDs(ctx context.Context, issue uuid.UUID) ([]uuid.UUID, error)

	// AllocateNumber takes the next issue number of a space.
	AllocateNumber(ctx context.Context, space uuid.UUID) (spaceKey string, number int64, err error)
	Create(context.Context, Draft) (uuid.UUID, error)
	// Save writes the draft if the issue is still at its version.
	Save(context.Context, Draft) (bool, error)
	Transition(ctx context.Context, issue, status uuid.UUID, resolution *uuid.UUID, version int32) (bool, error)
	// Assign sets the assignee as part of a change that already took a version.
	Assign(ctx context.Context, issue uuid.UUID, user *uuid.UUID) error
	Delete(ctx context.Context, issue uuid.UUID) error
	// Move places the issue in another space; its old key becomes an alias.
	Move(ctx context.Context, issue, space uuid.UUID, number int64, status uuid.UUID, parent *uuid.UUID) error
	AddAlias(ctx context.Context, key string, issue uuid.UUID) error

	Labels(ctx context.Context, issue uuid.UUID) ([]string, error)
	LabelsOf(ctx context.Context, issues []uuid.UUID) (map[uuid.UUID][]string, error)
	SetLabels(ctx context.Context, issue uuid.UUID, labels []string) error

	// CanSee reports whether a user may see a space.
	CanSee(ctx context.Context, space, user uuid.UUID) (bool, error)

	RecordChanges(ctx context.Context, issue uuid.UUID, changes []Change) error
	History(ctx context.Context, issue uuid.UUID) ([]HistoryRow, error)
	Publish(context.Context, Event) error

	// ClaimIdempotencyKey reserves a key for a request. When it was claimed
	// before, it returns the earlier request's hash and what that created.
	ClaimIdempotencyKey(ctx context.Context, key, requestHash string) (IdempotencyClaim, error)
	SetIdempotencyResource(ctx context.Context, key string, issue uuid.UUID) error
}

// IdempotencyClaim is the state of an idempotency key.
type IdempotencyClaim struct {
	Fresh       bool
	RequestHash string
	ResourceID  *uuid.UUID
}

// Workflows answers which statuses issues can be in and move between.
type Workflows interface {
	Workflow(ctx context.Context, space, issueType uuid.UUID) (uuid.UUID, error)
	InitialStatus(ctx context.Context, workflow uuid.UUID) (uuid.UUID, error)
	// Transitions are the moves out of a status, with their rules, to the
	// statuses that apply in the space.
	Transitions(ctx context.Context, workflow, from, space uuid.UUID) ([]Transition, error)
	HasStatus(ctx context.Context, workflow, status uuid.UUID) (bool, error)
}

// WorkflowDefinitions stores workflows and the scheme that picks them in a
// space.
type WorkflowDefinitions interface {
	// Workflows are the organization's workflows and, with a space, its own.
	Workflows(ctx context.Context, space *uuid.UUID) ([]Workflow, error)
	// WorkflowDefinition is one workflow and the space owning it, or apperr.ErrNotFound.
	WorkflowDefinition(ctx context.Context, id uuid.UUID) (Workflow, *uuid.UUID, error)
	// CreateWorkflow returns apperr.ErrConflict for a name already taken, as
	// does SaveWorkflow.
	CreateWorkflow(ctx context.Context, space *uuid.UUID, d WorkflowDraft) (uuid.UUID, error)
	// SaveWorkflow replaces the definition if the workflow is still at version.
	// Transitions keep their ids when given.
	SaveWorkflow(ctx context.Context, id uuid.UUID, version int32, d WorkflowDraft) (bool, error)
	// DeleteWorkflow refuses the default and returns apperr.ErrInUse while a space uses it.
	DeleteWorkflow(ctx context.Context, id uuid.UUID) (bool, error)
	DefaultWorkflow(ctx context.Context) (uuid.UUID, error)
	// SetDefaultWorkflow makes an organization-wide workflow the default.
	SetDefaultWorkflow(ctx context.Context, id uuid.UUID) (bool, error)
	// Stranded counts the issues following the workflow in statuses outside keep.
	Stranded(ctx context.Context, workflow uuid.UUID, keep []uuid.UUID) ([]Stranded, error)
	// StrandedInSpace counts a space's issues of a type in statuses outside keep.
	StrandedInSpace(ctx context.Context, space, issueType uuid.UUID, keep []uuid.UUID) ([]Stranded, error)
	Scheme(ctx context.Context, space uuid.UUID) (WorkflowScheme, error)
	SetScheme(ctx context.Context, space uuid.UUID, name string, s WorkflowScheme) error
}

// Placement is the project and milestone an issue is in.
type Placement struct {
	Project   *ProjectRef
	Milestone *Ref
}

// Projects places issues in projects, which the projects context manages.
type Projects interface {
	Placement(ctx context.Context, issue uuid.UUID) (Placement, error)
	ResolveProject(ctx context.Context, ref string) (Ref, error)
	ResolveMilestone(ctx context.Context, project uuid.UUID, ref string) (Ref, error)
	// SetProject moves the issue, and the descendants that were in old with it.
	SetProject(ctx context.Context, issue uuid.UUID, project, old *uuid.UUID) error
	SetMilestone(ctx context.Context, issue uuid.UUID, project, milestone, old *uuid.UUID) error
}

// Types stores types, priorities and resolutions.
type Types interface {
	ResolveType(ctx context.Context, space uuid.UUID, ref string) (Type, error)
	ResolvePriority(ctx context.Context, space uuid.UUID, ref string) (uuid.UUID, error)
	ResolveResolution(ctx context.Context, ref string) (uuid.UUID, error)

	Types(ctx context.Context, space *uuid.UUID) ([]ConfigType, error)
	Statuses(ctx context.Context, space *uuid.UUID) ([]ConfigStatus, error)
	Priorities(ctx context.Context, space *uuid.UUID) ([]ConfigPriority, error)
	Resolutions(context.Context) ([]ConfigResolution, error)

	CreateType(ctx context.Context, space *uuid.UUID, name string, description *string, level int32) (uuid.UUID, error)
	UpdateType(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, description *string) (bool, error)
	// DeleteType and DeletePriority return apperr.ErrInUse while issues use it.
	DeleteType(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error)
	CreatePriority(ctx context.Context, space *uuid.UUID, name string, color *string, order *int32) (uuid.UUID, error)
	UpdatePriority(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, color *string, order *int32) (bool, error)
	DeletePriority(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error)
}

// Statuses stores statuses and keeps workflows and boards in step.
type Statuses interface {
	// Status is the status and the space it belongs to, nil for organization-wide.
	Status(ctx context.Context, id uuid.UUID) (space *uuid.UUID, err error)
	// CreateStatus returns apperr.ErrConflict for a name already taken, as do
	// UpdateStatus, CreateField and UpdateField.
	CreateStatus(ctx context.Context, space *uuid.UUID, name string, description *string, category string) (uuid.UUID, error)
	// OfferStatus adds a new status to the default workflow, reachable from
	// any other, and places it on the boards that can show it.
	OfferStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, category string) error
	UpdateStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID, ch StatusChange) (bool, error)
	// RenameStatusTransitions renames the open transitions named after the
	// status. Call it before renaming the status.
	RenameStatusTransitions(ctx context.Context, id uuid.UUID, name string) error
	StatusInUse(ctx context.Context, id uuid.UUID) (bool, error)
	IsInitialStatus(ctx context.Context, id uuid.UUID) (bool, error)
	// DeleteStatus removes the status from workflows and boards. It returns
	// apperr.ErrInUse while something uses it.
	DeleteStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID) error
}

// Fields stores custom fields, their values and layouts.
type Fields interface {
	Fields(ctx context.Context, space *uuid.UUID) ([]Field, error)
	CreateField(ctx context.Context, space *uuid.UUID, field Field) (uuid.UUID, error)
	// UpdateField changes what is given; nil options stay as they are.
	UpdateField(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, description *string, options []FieldOption) (bool, error)
	DeleteField(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error)
	// ClearOffScale and ClearRemovedOptions drop values a field no longer offers.
	ClearOffScale(ctx context.Context, field uuid.UUID, keep []float64) error
	ClearRemovedOptions(ctx context.Context, field uuid.UUID, keep []string) error

	Values(ctx context.Context, issues []uuid.UUID) ([]StoredValue, error)
	SetValues(ctx context.Context, issue, field uuid.UUID, values []Value) error

	// Layout is the stored order of a space, or of the organization's template
	// when space is nil, or apperr.ErrNotFound.
	Layout(ctx context.Context, space *uuid.UUID) ([]LayoutItem, error)
	SetLayout(ctx context.Context, space *uuid.UUID, items []LayoutItem) error
	DeleteLayout(ctx context.Context, space *uuid.UUID) error
}

// CommentFinder finds a visible comment's issue and author, for contexts that
// cite comments.
type CommentFinder interface {
	// Comment is a visible comment, or apperr.ErrNotFound.
	Comment(ctx context.Context, id uuid.UUID) (Authored, error)
}

// Collaboration stores links, comments, watches and attachments.
type Collaboration interface {
	LinkTypes(context.Context) ([]LinkType, error)
	ResolveLinkType(ctx context.Context, ref string) (LinkType, error)
	Links(ctx context.Context, issue uuid.UUID) (Links, error)
	// LinkEnds are the two issues a link joins.
	LinkEnds(ctx context.Context, link uuid.UUID) (source, destination uuid.UUID, err error)
	CreateLink(ctx context.Context, source, destination, linkType uuid.UUID) error
	DeleteLink(ctx context.Context, link uuid.UUID) error
	CreateRemoteLink(ctx context.Context, issue uuid.UUID, link RemoteLinkInput) error
	DeleteRemoteLink(ctx context.Context, issue, link uuid.UUID) (bool, error)

	Comments(ctx context.Context, issue uuid.UUID, limit, offset int32) ([]Comment, error)
	CommentFinder
	Role(ctx context.Context, space uuid.UUID, name string) (uuid.UUID, error)
	Group(ctx context.Context, ref string) (uuid.UUID, error)
	// CanRestrict reports whether the caller may limit a comment to the role or group.
	CanRestrict(ctx context.Context, issue uuid.UUID, role, group *uuid.UUID) (bool, error)
	CreateComment(context.Context, NewComment) (uuid.UUID, error)
	UpdateComment(ctx context.Context, id uuid.UUID, body string) error
	DeleteComment(ctx context.Context, id uuid.UUID) error

	Social(ctx context.Context, issue uuid.UUID) (Social, error)
	Watch(ctx context.Context, issue, user uuid.UUID, on bool) error
	Watchers(ctx context.Context, issue uuid.UUID) ([]spaces.Person, error)

	Attachments(ctx context.Context, issue uuid.UUID) ([]Attachment, error)
	Attachment(ctx context.Context, id uuid.UUID) (StoredAttachment, error)
	CreateAttachment(context.Context, NewAttachment) (Attachment, error)
	DeleteAttachment(ctx context.Context, id uuid.UUID) error
}

// Files keeps the contents of attachments.
type Files interface {
	// Configured reports whether attachments can be stored at all.
	Configured() bool
	// Put stores at most limit bytes, or returns ErrFileTooLarge.
	Put(r io.Reader, limit int64) (path string, size int64, sha256 []byte, err error)
	Open(path string) (io.ReadCloser, error)
}

// Repository is everything issues store.
type Repository interface {
	Issues
	Workflows
	WorkflowDefinitions
	Projects
	Types
	Statuses
	Fields
	Collaboration
}
