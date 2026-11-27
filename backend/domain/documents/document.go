// Package documents holds markdown pages kept in a space, optionally sorted into
// groups. They follow the space's access: viewers read, editors write.
package documents

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
	"app/shared/apperr"
	"app/shared/patch"
)

// ErrStale means the document changed since the caller read it.
var ErrStale = apperr.ConflictError("document changed since you read it; fetch it again")

const maxBody = 1 << 20 // 1 MiB of markdown

type Group struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Position float64   `json:"position"`
}

// Summary is a document without its body, for lists.
type Summary struct {
	ID        uuid.UUID      `json:"id"`
	GroupID   *uuid.UUID     `json:"group_id"`
	Title     string         `json:"title"`
	Position  float64        `json:"position"`
	UpdatedAt time.Time      `json:"updated_at"`
	UpdatedBy *spaces.Person `json:"updated_by"`
}

type Document struct {
	Summary
	Space     string         `json:"space"`
	Body      string         `json:"body"`
	Version   int32          `json:"version"`
	CreatedAt time.Time      `json:"created_at"`
	CreatedBy *spaces.Person `json:"created_by"`
}

type Tree struct {
	Groups    []Group   `json:"groups"`
	Documents []Summary `json:"documents"`
}

func checkTitle(t string) error {
	if utf8.RuneCountInString(t) > 255 {
		return apperr.InvalidError("title must be at most 255 characters")
	}
	return nil
}

func checkBody(b string) error {
	if len(b) > maxBody {
		return apperr.InvalidError("document is larger than 1 MiB")
	}
	return nil
}

// Draft is what is given to create a document.
type Draft struct {
	Title   string     `json:"title"`
	Body    string     `json:"body"`
	GroupID *uuid.UUID `json:"group_id"`
}

// Prepare checks and normalises the draft.
func (d Draft) Prepare() (Draft, error) {
	d.Title = strings.TrimSpace(d.Title)
	if err := checkTitle(d.Title); err != nil {
		return d, err
	}
	return d, checkBody(d.Body)
}

// Changes to a document. With Version, they are refused if the document changed
// since; without, they apply to the latest.
type Changes struct {
	Version  *int32               `json:"version"`
	Title    patch.Opt[string]    `json:"title"`
	Body     patch.Opt[string]    `json:"body"`
	GroupID  patch.Opt[uuid.UUID] `json:"group_id"`
	Position patch.Opt[float64]   `json:"position"`
}

// Apply returns the document with the changes made to it.
func (d Document) Apply(c Changes) (Document, error) {
	if c.Version != nil && *c.Version != d.Version {
		return d, ErrStale
	}
	if c.Title.Set {
		d.Title = strings.TrimSpace(c.Title.V)
		if err := checkTitle(d.Title); err != nil {
			return d, err
		}
	}
	if c.Body.Set {
		d.Body = c.Body.V
		if err := checkBody(d.Body); err != nil {
			return d, err
		}
	}
	if c.GroupID.Set {
		d.GroupID = nil
		if !c.GroupID.Null {
			d.GroupID = &c.GroupID.V
		}
	}
	if c.Position.Set && !c.Position.Null {
		d.Position = c.Position.V
	}
	return d, nil
}

// CleanGroupName checks and normalises a group's name.
func CleanGroupName(n string) (string, error) {
	n = strings.TrimSpace(n)
	if n == "" || utf8.RuneCountInString(n) > 100 {
		return n, apperr.InvalidError("group name must be 1-100 characters")
	}
	return n, nil
}

// GroupChanges renames or moves a group.
type GroupChanges struct {
	Name     *string  `json:"name"`
	Position *float64 `json:"position"`
}
