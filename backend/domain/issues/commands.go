package issues

import (
	"encoding/json"
	"strconv"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
	"app/shared/patch"
)

// NewIssue is what is given to create an issue. Its JSON form identifies a
// request for idempotency, so field order matters.
type NewIssue struct {
	Title       string                     `json:"title"`
	Description *string                    `json:"description"`
	Type        string                     `json:"type"`     // name or id; default Task
	Priority    *string                    `json:"priority"` // name or id; default Medium
	AssigneeID  *uuid.UUID                 `json:"assignee_id"`
	ReporterID  *uuid.UUID                 `json:"reporter_id"` // default: the caller
	Parent      *string                    `json:"parent"`      // issue key
	Project     *string                    `json:"project"`     // id or name; default: the parent's
	Milestone   *string                    `json:"milestone"`   // id or name, in the project
	Labels      []string                   `json:"labels"`
	StartDate   *string                    `json:"start_date"`
	DueDate     *string                    `json:"due_date"`
	Fields      map[string]json.RawMessage `json:"fields"` // custom field id or name to value
}

// Changes to an issue. Absent fields stay as they are.
type Changes struct {
	Version     *int32                     `json:"version"` // the version you read; rejects stale writes
	Title       patch.Opt[string]          `json:"title"`
	Description patch.Opt[string]          `json:"description"`
	Type        patch.Opt[string]          `json:"type"`
	Priority    patch.Opt[string]          `json:"priority"`
	AssigneeID  patch.Opt[uuid.UUID]       `json:"assignee_id"`
	ReporterID  patch.Opt[uuid.UUID]       `json:"reporter_id"`
	Parent      patch.Opt[string]          `json:"parent"`
	Project     patch.Opt[string]          `json:"project"`   // id or name; moves the descendants that followed it
	Milestone   patch.Opt[string]          `json:"milestone"` // id or name, in the (new) project
	Labels      patch.Opt[[]string]        `json:"labels"`
	StartDate   patch.Opt[string]          `json:"start_date"`
	DueDate     patch.Opt[string]          `json:"due_date"`
	Fields      map[string]json.RawMessage `json:"fields"` // custom field id or name to value; null clears
}

// Draft is the stored fields of an issue about to be written. For an existing
// issue, it is written only if the issue is still at Version.
type Draft struct {
	ID          uuid.UUID
	SpaceID     uuid.UUID
	Number      int64
	Title       string
	Description *string
	ParentID    *uuid.UUID
	TypeID      uuid.UUID
	StatusID    uuid.UUID
	PriorityID  *uuid.UUID
	ReporterID  *uuid.UUID
	AssigneeID  *uuid.UUID
	StartDate   *time.Time
	DueDate     *time.Time
	Version     int32
}

// Draft starts a change from the issue as it is.
func (r Record) Draft() Draft {
	return Draft{ID: r.ID, SpaceID: r.SpaceID, Version: r.Version, Title: r.Title, Description: r.Description,
		ParentID: r.ParentID, TypeID: r.TypeID, StatusID: r.StatusID, PriorityID: r.PriorityID, ReporterID: r.ReporterID,
		AssigneeID: r.AssigneeID, StartDate: r.StartDate, DueDate: r.DueDate}
}

// ListFilter narrows a space's issue list.
type ListFilter struct {
	Status, Category, Type, Assignee, Parent string
	Limit                                    int
	Before                                   int64
}

// ListQuery is a checked ListFilter.
type ListQuery struct {
	SpaceID                uuid.UUID
	Status, Category, Type *string
	AssigneeID             *uuid.UUID
	Unassigned             bool
	ParentID               *uuid.UUID
	Before                 *int64
	Limit                  int
}

// Query checks the filter for a caller. The parent is resolved separately.
func (f ListFilter) Query(m identity.Member) (ListQuery, error) {
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 50
	}
	q := ListQuery{Limit: f.Limit, Status: Blank(f.Status), Category: Blank(f.Category), Type: Blank(f.Type)}
	if f.Before > 0 {
		q.Before = &f.Before
	}
	switch f.Assignee {
	case "":
	case "me":
		q.AssigneeID = &m.UserID
	case "unassigned", "none":
		q.Unassigned = true
	default:
		id, err := uuid.Parse(f.Assignee)
		if err != nil {
			return q, apperr.InvalidError("assignee must be me, unassigned or a user id")
		}
		q.AssigneeID = &id
	}
	return q, nil
}

// Listed is a row of an issue list, with the number paging continues from.
type Listed struct {
	Summary
	Number int64
}

// TransitionRequest moves an issue along its workflow.
type TransitionRequest struct {
	Version    *int32  `json:"version"`
	Transition string  `json:"transition"` // id, name, or the target status name
	Resolution *string `json:"resolution"` // for done statuses; default Done
}

// MoveRequest moves an issue to another space.
type MoveRequest struct {
	Version *int32  `json:"version"`
	Space   string  `json:"space"`  // target space key
	Status  *string `json:"status"` // needed when the current status is not in the target workflow
}

// UnknownRef is the error for a name or id that matches nothing.
func UnknownRef(kind, ref string) error {
	return apperr.InvalidError("unknown " + kind + " " + strconv.Quote(ref))
}
