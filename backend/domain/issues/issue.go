// Package issues holds work items: what they are, the rules they follow and
// their configuration.
//
// Every change bumps the issue's version (optimistic locking), records history
// and writes an outbox event in the same transaction.
package issues

import (
	"fmt"
	"time"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

const DateLayout = "2006-01-02"

type Ref struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type Type struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	HierarchyLevel int32     `json:"hierarchy_level"`
}

type Status struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
}

type Summary struct {
	Key            string         `json:"key"`
	Title          string         `json:"title"`
	Type           string         `json:"type,omitempty"`
	Status         string         `json:"status,omitempty"`
	StatusCategory string         `json:"status_category,omitempty"`
	Priority       *string        `json:"priority,omitempty"`
	Assignee       *spaces.Person `json:"assignee,omitempty"`
	UpdatedAt      *time.Time     `json:"updated_at,omitempty"`
}

type Issue struct {
	ID          uuid.UUID      `json:"id"`
	Key         string         `json:"key"`
	Space       string         `json:"space"`
	Title       string         `json:"title"`
	Description *string        `json:"description"`
	Type        Type           `json:"type"`
	Status      Status         `json:"status"`
	Priority    *Ref           `json:"priority"`
	Resolution  *Ref           `json:"resolution"`
	Assignee    *spaces.Person `json:"assignee"`
	Reporter    *spaces.Person `json:"reporter"`
	Creator     *spaces.Person `json:"creator"`
	Parent      *Summary       `json:"parent"`
	Children    []Summary      `json:"children"`
	Labels      []string       `json:"labels"`
	Project     *ProjectRef    `json:"project"`
	Milestone   *Ref           `json:"milestone"`
	StartDate   *string        `json:"start_date"`
	DueDate     *string        `json:"due_date"`
	Version     int32          `json:"version"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	ResolvedAt  *time.Time     `json:"resolved_at"`
	Permission  spaces.Level   `json:"permission"`
	Fields      map[string]any `json:"fields"` // custom field id to value
	Social
}

// ProjectRef is the project an issue belongs to.
type ProjectRef struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Color string    `json:"color"`
	Icon  string    `json:"icon"`
}

// Social is the votes and watches on an issue, and the caller's part in them.
type Social struct {
	Votes    int64 `json:"votes"`
	Voted    bool  `json:"voted"`
	Watchers int64 `json:"watchers"`
	Watching bool  `json:"watching"`
}

// Key is the public key of the numbered issue in a space.
func Key(space string, number int64) string { return fmt.Sprintf("%s-%d", space, number) }

// Date renders a calendar date, or nil.
func Date(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.Format(DateLayout)
	return &s
}
