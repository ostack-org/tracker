package boards

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/google/uuid"

	"app/identity"
	"app/platform/apperr"
	"app/platform/db/store"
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

// stored keeps spaces by id, so filters survive a space's key changing.
type stored struct {
	Criteria
	SpaceIDs []uuid.UUID `json:"space_ids,omitempty"`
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

// normalize validates criteria and resolves space keys to ids.
func normalize(ctx context.Context, q *store.Queries, c Criteria) (stored, error) {
	var err error
	if c.Spaces, err = clean(c.Spaces, "spaces", false); err != nil {
		return stored{}, err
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
			return stored{}, err
		}
	}
	for _, v := range c.StatusCategories {
		if !slices.Contains(categories, v) {
			return stored{}, apperr.InvalidError("status_categories must be todo, in_progress or done")
		}
	}
	for _, v := range c.Assignees {
		if _, err := uuid.Parse(v); err != nil && v != "me" && v != "unassigned" {
			return stored{}, apperr.InvalidError(`assignees must be "me", "unassigned" or user ids`)
		}
	}
	c.Text = strings.TrimSpace(c.Text)
	if len(c.Text) > 255 {
		return stored{}, apperr.InvalidError("text: at most 255 characters")
	}
	out := stored{Criteria: c}
	if len(c.Spaces) > 0 {
		rows, err := q.SpaceIDsByKey(ctx, c.Spaces)
		if err != nil {
			return out, err
		}
		for _, k := range c.Spaces {
			i := slices.IndexFunc(rows, func(r store.SpaceIDsByKeyRow) bool { return r.Key == k })
			if i < 0 {
				return out, apperr.InvalidError("unknown space " + k)
			}
			out.SpaceIDs = append(out.SpaceIDs, rows[i].ID)
		}
	}
	out.Spaces = nil
	return out, nil
}

// load reads stored criteria back, with current space keys. Spaces the
// caller cannot see drop out.
func load(ctx context.Context, q *store.Queries, raw []byte) (stored, error) {
	var s stored
	if len(raw) == 0 {
		return s, nil
	}
	if err := json.Unmarshal(raw, &s); err != nil {
		return s, err
	}
	s.Spaces = []string{}
	if len(s.SpaceIDs) > 0 {
		rows, err := q.SpaceKeysByID(ctx, s.SpaceIDs)
		if err != nil {
			return s, err
		}
		for _, r := range rows {
			s.Spaces = append(s.Spaces, r.Key)
		}
		slices.Sort(s.Spaces)
	}
	return s, nil
}

// params turns criteria into the card query's arguments for this caller.
func (s stored) params(m identity.Member) store.BoardCardsParams {
	nz := func(v []string) []string {
		if v == nil {
			return []string{}
		}
		return v
	}
	p := store.BoardCardsParams{
		SpaceIds: s.SpaceIDs, Types: nz(s.Types), Statuses: nz(s.Statuses), Categories: nz(s.StatusCategories),
		Priorities: nz(s.Priorities), Labels: nz(s.Labels), Assignees: []uuid.UUID{},
		MinLevel: -1, MaxLevel: 0, Lim: 1000,
	}
	if p.SpaceIds == nil {
		p.SpaceIds = []uuid.UUID{}
	}
	for _, a := range s.Assignees {
		p.FilterAssignee = true
		switch a {
		case "me":
			p.Assignees = append(p.Assignees, m.UserID)
		case "unassigned":
			p.Unassigned = true
		default:
			p.Assignees = append(p.Assignees, uuid.MustParse(a))
		}
	}
	if s.Text != "" {
		t := strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(s.Text)
		p.Text = &t
	}
	// Epics and above appear only when asked for by type.
	if len(s.Types) > 0 {
		p.MaxLevel = 10
	}
	return p
}
