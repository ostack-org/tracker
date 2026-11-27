package boards

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// Criteria selects issues. It is the structured form of a natural-language
// request ("open bugs assigned to me in PAY"): fields combine with AND, values
// within a field with OR, and an empty field matches anything. There is no
// query language; agents and the UI fill these fields directly.
type Criteria struct {
	Spaces           []string `json:"spaces,omitempty"`            // space keys
	Types            []string `json:"types,omitempty"`             // issue type names
	Statuses         []string `json:"statuses,omitempty"`          // status names
	StatusCategories []string `json:"status_categories,omitempty"` // todo, in_progress, done
	Priorities       []string `json:"priorities,omitempty"`        // priority names
	Assignees        []string `json:"assignees,omitempty"`         // "me", "unassigned" or user ids
	Labels           []string `json:"labels,omitempty"`
	Text             string   `json:"text,omitempty"` // in the title, or an exact issue key
}

// StoredCriteria keeps spaces by id, so filters survive a space's key
// changing.
type StoredCriteria struct {
	Criteria
	SpaceIDs []uuid.UUID `json:"space_ids,omitempty"`
}

// Spaces translates between the keys and ids of spaces. Both methods leave out
// spaces the caller cannot see.
type Spaces interface {
	SpaceIDs(ctx context.Context, keys []string) (map[string]uuid.UUID, error)
	SpaceKeys(ctx context.Context, ids []uuid.UUID) ([]string, error)
}

var categories = []string{"todo", "in_progress", "done"}

func clean(list []string, field string, lower bool) ([]string, error) {
	if len(list) > 50 {
		return nil, apperr.InvalidError(field + ": at most 50 values")
	}
	out := []string{}
	for _, v := range list {
		if v = strings.TrimSpace(v); v == "" || len(v) > 255 {
			return nil, apperr.InvalidError(field + ": values must be 1-255 characters")
		}
		if lower {
			v = strings.ToLower(v)
		}
		out = append(out, v)
	}
	slices.Sort(out)
	return slices.Compact(out), nil
}

// Clean validates criteria and puts them in canonical form.
func (c Criteria) Clean() (Criteria, error) {
	var err error
	if c.Spaces, err = clean(c.Spaces, "spaces", false); err != nil {
		return c, err
	}
	for i := range c.Spaces {
		c.Spaces[i] = strings.ToUpper(c.Spaces[i])
	}
	for _, f := range []struct {
		list  *[]string
		name  string
		lower bool
	}{
		{&c.Types, "types", true}, {&c.Statuses, "statuses", true}, {&c.StatusCategories, "status_categories", true},
		{&c.Priorities, "priorities", true}, {&c.Assignees, "assignees", true}, {&c.Labels, "labels", false},
	} {
		if *f.list, err = clean(*f.list, f.name, f.lower); err != nil {
			return c, err
		}
	}
	for _, v := range c.StatusCategories {
		if !slices.Contains(categories, v) {
			return c, apperr.InvalidError("status_categories must be todo, in_progress or done")
		}
	}
	for _, v := range c.Assignees {
		if _, err := uuid.Parse(v); err != nil && v != "me" && v != "unassigned" {
			return c, apperr.InvalidError(`assignees must be "me", "unassigned" or user ids`)
		}
	}
	c.Text = strings.TrimSpace(c.Text)
	if len(c.Text) > 255 {
		return c, apperr.InvalidError("text: at most 255 characters")
	}
	return c, nil
}

// Normalize validates criteria and resolves space keys to ids.
func Normalize(ctx context.Context, spaces Spaces, c Criteria) (StoredCriteria, error) {
	c, err := c.Clean()
	if err != nil {
		return StoredCriteria{}, err
	}
	out := StoredCriteria{Criteria: c}
	if len(c.Spaces) > 0 {
		ids, err := spaces.SpaceIDs(ctx, c.Spaces)
		if err != nil {
			return out, err
		}
		for _, k := range c.Spaces {
			id, ok := ids[k]
			if !ok {
				return out, apperr.InvalidError("unknown space " + k)
			}
			out.SpaceIDs = append(out.SpaceIDs, id)
		}
	}
	out.Spaces = nil
	return out, nil
}

// WithKeys fills in the current keys of the stored spaces. Spaces the caller
// cannot see drop out.
func (s StoredCriteria) WithKeys(ctx context.Context, spaces Spaces) (StoredCriteria, error) {
	if len(s.SpaceIDs) == 0 {
		return s, nil
	}
	keys, err := spaces.SpaceKeys(ctx, s.SpaceIDs)
	if err != nil {
		return s, err
	}
	slices.Sort(keys)
	s.Spaces = keys
	return s, nil
}

// CardQuery selects cards. Empty lists match anything.
type CardQuery struct {
	SpaceIDs       []uuid.UUID
	Types          []string
	Statuses       []string
	Categories     []string
	Priorities     []string
	Labels         []string
	FilterAssignee bool
	Assignees      []uuid.UUID
	Unassigned     bool
	Text           string
	MinLevel       int32 // hierarchy levels: -1 sub-task, 0 standard, 1 and up epics
	MaxLevel       int32
	SprintID       *uuid.UUID
	Backlog        bool       // unfinished issues in no open sprint
	DoneSince      *time.Time // hide issues done before this
	Recent         bool       // newest first, not in rank order
	Offset         int32
	Limit          int32
}

// AllLevels is a MaxLevel that includes every epic and above.
const AllLevels = 10

// Query turns criteria into the cards this caller asked for.
func (s StoredCriteria) Query(m identity.Member) CardQuery {
	q := CardQuery{
		SpaceIDs: s.SpaceIDs, Types: s.Types, Statuses: s.Statuses, Categories: s.StatusCategories,
		Priorities: s.Priorities, Labels: s.Labels, Text: s.Text, MinLevel: -1, MaxLevel: 0, Limit: 1000,
	}
	for _, a := range s.Assignees {
		q.FilterAssignee = true
		switch a {
		case "me":
			q.Assignees = append(q.Assignees, m.UserID)
		case "unassigned":
			q.Unassigned = true
		default:
			q.Assignees = append(q.Assignees, uuid.MustParse(a))
		}
	}
	// Epics and above appear only when asked for by type.
	if len(s.Types) > 0 {
		q.MaxLevel = AllLevels
	}
	return q
}
