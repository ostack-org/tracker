// Package boards describes agile boards: columns mapped to statuses, sprints,
// the backlog and ranking.
//
// A board has a home space, which decides who may see and configure it, and
// criteria choosing its issues, which may span several spaces. Callers only
// ever see issues they could see anyway.
package boards

import (
	"slices"
	"strings"
	"time"

	spaces "app/domain/spaces"
	"app/shared/apperr"
	"app/shared/uuid"
)

// DoneWindow is how long Kanban boards show done issues, as Jira does.
const DoneWindow = 14 * 24 * time.Hour

// Types are the kinds of board.
var Types = []string{"kanban", "scrum", "list", "calendar", "timeline"}

type Status struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
	Color    *string   `json:"color,omitempty"`
}

type Column struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Statuses []Status  `json:"statuses"`
	WipMin   *int32    `json:"wip_min"`
	WipMax   *int32    `json:"wip_max"`
}

type Board struct {
	ID         uuid.UUID    `json:"id"`
	Name       string       `json:"name"`
	Type       string       `json:"type"`
	Space      string       `json:"space"`
	Request    *string      `json:"request"` // the natural-language request behind the criteria
	Criteria   Criteria     `json:"criteria"`
	Columns    []Column     `json:"columns"`
	Settings   Settings     `json:"settings"`
	Permission spaces.Level `json:"permission"`
}

// Record is a board as stored.
type Record struct {
	ID       uuid.UUID
	Name     string
	Type     string
	SpaceID  *uuid.UUID
	SpaceKey string
	FilterID *uuid.UUID
	Request  *string
	Criteria StoredCriteria
	Settings Settings
}

// HasSprints refuses boards that do not run sprints.
func (r Record) HasSprints() error {
	if r.Type != "scrum" {
		return apperr.InvalidError("only scrum boards have sprints")
	}
	return nil
}

// StatusSpaces are the spaces whose statuses the board's columns may use.
func (r Record) StatusSpaces() []uuid.UUID {
	if len(r.Criteria.SpaceIDs) == 0 && r.SpaceID != nil {
		return []uuid.UUID{*r.SpaceID}
	}
	return r.Criteria.SpaceIDs
}

// Settings are a board's display choices.
type Settings struct {
	// What cards show under the title: priority,
	// parent, labels or custom field ids. Nil means the default set.
	CardFields []string `json:"card_fields"`
}

// DefaultCardFields is what cards show unless the board chooses otherwise,
// besides story points while the organization has that field.
func DefaultCardFields() []string { return []string{"priority", "parent"} }

// Chosen checks a choice of card fields. Choosing none is a choice too.
func (s Settings) Chosen() (Settings, error) {
	cf := s.CardFields
	if cf == nil {
		cf = []string{}
	}
	if len(cf) > 20 || slices.ContainsFunc(cf, func(k string) bool { return k == "" || len(k) > 64 }) {
		return s, apperr.InvalidError("card_fields takes up to 20 field keys")
	}
	return Settings{CardFields: cf}, nil
}

type Summary struct {
	ID           uuid.UUID  `json:"id"`
	Name         string     `json:"name"`
	Type         string     `json:"type"`
	Space        string     `json:"space"`
	ActiveSprint *SprintRef `json:"active_sprint"` // the sprint running on a scrum board, if any
}

// SprintRef names a sprint without its details.
type SprintRef struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type NewBoard struct {
	Name     string    `json:"name"`
	Type     string    `json:"type"`  // kanban (default), scrum, list, calendar, timeline
	Space    string    `json:"space"` // home space key
	Request  *string   `json:"request"`
	Criteria *Criteria `json:"criteria"` // default: every issue in the home space
}

// Prepare checks a new board and applies the defaults.
func (n NewBoard) Prepare() (NewBoard, error) {
	var err error
	if n.Name, err = CleanName(n.Name); err != nil {
		return n, err
	}
	if n.Type == "" {
		n.Type = "kanban"
	}
	if !slices.Contains(Types, n.Type) {
		return n, apperr.InvalidError("type must be one of " + strings.Join(Types, ", "))
	}
	return n, nil
}

type Changes struct {
	Name     *string   `json:"name"`
	Request  *string   `json:"request"`
	Criteria *Criteria `json:"criteria"`
	Settings *Settings `json:"settings"`
}

// CleanName checks the name of a board, column or sprint.
func CleanName(n string) (string, error) {
	if n = strings.TrimSpace(n); n == "" || len([]rune(n)) > 80 {
		return "", apperr.InvalidError("name must be 1-80 characters")
	}
	return n, nil
}

// Blank is the trimmed text, or nil when there is none.
func Blank(s *string) *string {
	if s == nil {
		return nil
	}
	if t := strings.TrimSpace(*s); t != "" {
		return &t
	}
	return nil
}

type ColumnInput struct {
	Name     string   `json:"name"`
	Statuses []string `json:"statuses"` // status names or ids
	WipMin   *int32   `json:"wip_min"`
	WipMax   *int32   `json:"wip_max"`
}

// NewColumn is a column to be stored, with the statuses it holds.
type NewColumn struct {
	Name     string
	Position int32
	WipMin   *int32
	WipMax   *int32
	Statuses []uuid.UUID
}

// PlanColumns checks a board's new columns against the statuses it may use. A
// status sits in at most one column.
func PlanColumns(in []ColumnInput, known []Status) ([]NewColumn, error) {
	used := map[uuid.UUID]bool{}
	out := make([]NewColumn, 0, len(in))
	for i, c := range in {
		name, err := CleanName(c.Name)
		if err != nil {
			return nil, err
		}
		if (c.WipMin != nil && *c.WipMin < 0) || (c.WipMax != nil && *c.WipMax < 1) ||
			(c.WipMin != nil && c.WipMax != nil && *c.WipMin > *c.WipMax) {
			return nil, apperr.InvalidError("column " + name + ": WIP limits must satisfy 0 <= min <= max, max >= 1")
		}
		col := NewColumn{Name: name, Position: int32(i), WipMin: c.WipMin, WipMax: c.WipMax}
		for _, ref := range c.Statuses {
			j := slices.IndexFunc(known, func(s Status) bool { return s.ID.String() == ref || strings.EqualFold(s.Name, ref) })
			if j < 0 {
				return nil, apperr.InvalidError("unknown status " + ref)
			}
			st := known[j]
			if used[st.ID] {
				return nil, apperr.InvalidError("status " + st.Name + " is in two columns")
			}
			used[st.ID] = true
			col.Statuses = append(col.Statuses, st.ID)
		}
		out = append(out, col)
	}
	return out, nil
}

// ColumnPerStatus is the layout of a new board.
func ColumnPerStatus(statuses []Status) []NewColumn {
	out := make([]NewColumn, len(statuses))
	for i, s := range statuses {
		out[i] = NewColumn{Name: s.Name, Position: int32(i), Statuses: []uuid.UUID{s.ID}}
	}
	return out
}
