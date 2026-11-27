package issues

import (
	"app/platform/apperr"
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"app/identity"
	"app/platform/db/store"
	"app/spaces"
)

// Issue configuration: types, statuses, priorities and resolutions. Rows
// without a space apply everywhere and belong to org admins; a space's own
// rows belong to its administrators.

var colorRE = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)

type ConfigType struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	Description    *string   `json:"description"`
	HierarchyLevel int32     `json:"hierarchy_level"`
	Space          bool      `json:"space_specific"`
}

type ConfigStatus struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	Category    string    `json:"category"`
	Space       bool      `json:"space_specific"`
}

type ConfigPriority struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Color     *string   `json:"color"`
	SortOrder int32     `json:"sort_order"`
	Space     bool      `json:"space_specific"`
}

type ConfigResolution struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
}

type Config struct {
	Types       []ConfigType       `json:"issue_types"`
	Statuses    []ConfigStatus     `json:"statuses"`
	Priorities  []ConfigPriority   `json:"priorities"`
	Resolutions []ConfigResolution `json:"resolutions"`
	Fields      []Field            `json:"fields"`
}

// scope resolves the optional space for a config call. need is checked only
// when a space is given; without one, writes need an org admin.
func scope(ctx context.Context, q *store.Queries, m identity.Member, spaceKey string, need spaces.Level, write bool) (*uuid.UUID, error) {
	if spaceKey == "" {
		if write && !m.IsAdmin() {
			return nil, apperr.ErrForbidden
		}
		return nil, nil
	}
	a, err := spaces.Check(ctx, q, m, spaceKey, need, write)
	if err != nil {
		return nil, err
	}
	return &a.ID, nil
}

// Config lists everything that applies in a space, or the organization-wide
// rows when spaceKey is empty.
func (s *Service) Config(ctx context.Context, m identity.Member, spaceKey string) (Config, error) {
	out := Config{Types: []ConfigType{}, Statuses: []ConfigStatus{}, Priorities: []ConfigPriority{}, Resolutions: []ConfigResolution{}}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		types, err := q.ListIssueTypes(ctx, sp)
		if err != nil {
			return err
		}
		for _, t := range types {
			out.Types = append(out.Types, ConfigType{t.ID, t.Name, t.Description, t.HierarchyLevel, t.SpaceID != nil})
		}
		statuses, err := q.ListStatuses(ctx, sp)
		if err != nil {
			return err
		}
		for _, t := range statuses {
			out.Statuses = append(out.Statuses, ConfigStatus{t.ID, t.Name, t.Description, t.Category, t.SpaceID != nil})
		}
		prios, err := q.ListPriorities(ctx, sp)
		if err != nil {
			return err
		}
		for _, t := range prios {
			out.Priorities = append(out.Priorities, ConfigPriority{t.ID, t.Name, t.Color, t.SortOrder, t.SpaceID != nil})
		}
		res, err := q.ListResolutions(ctx)
		for _, t := range res {
			out.Resolutions = append(out.Resolutions, ConfigResolution{t.ID, t.Name, t.Description})
		}
		if err != nil {
			return err
		}
		out.Fields, err = listFields(ctx, q, sp)
		return err
	})
	return out, err
}

type TypeInput struct {
	Space          string  `json:"space"` // key; empty for organization-wide
	Name           *string `json:"name"`
	Description    *string `json:"description"`
	HierarchyLevel *int32  `json:"hierarchy_level"` // -1 sub-task, 0 standard, 1 epic, 2+ above
}

func checkName(n *string, required bool) (*string, error) {
	if n == nil {
		if required {
			return nil, apperr.InvalidError("name is required")
		}
		return nil, nil
	}
	t := strings.TrimSpace(*n)
	if t == "" || len([]rune(t)) > 60 {
		return nil, apperr.InvalidError("name must be 1-60 characters")
	}
	return &t, nil
}

// inUse turns a foreign key violation on delete into a readable conflict.
func inUse(err error, what string) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" {
		return apperr.ConflictError(what + " is in use; move its issues first")
	}
	return err
}

func (s *Service) CreateType(ctx context.Context, m identity.Member, in TypeInput) (uuid.UUID, error) {
	name, err := checkName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	lvl := int32(0)
	if in.HierarchyLevel != nil {
		lvl = *in.HierarchyLevel
	}
	if lvl < -1 || lvl > 10 {
		return uuid.Nil, apperr.InvalidError("hierarchy_level must be between -1 and 10")
	}
	var id uuid.UUID
	err = s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		id, err = q.CreateIssueType(ctx, store.CreateIssueTypeParams{SpaceID: sp, Name: *name, Description: blank(deref(in.Description)), HierarchyLevel: lvl})
		return err
	})
	return id, err
}

// UpdateType renames or redescribes a type. Its hierarchy level is fixed,
// since existing parent links depend on it.
func (s *Service) UpdateType(ctx context.Context, m identity.Member, id uuid.UUID, in TypeInput) error {
	if in.HierarchyLevel != nil {
		return apperr.InvalidError("hierarchy_level cannot change; create a new type")
	}
	name, err := checkName(in.Name, false)
	if err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.UpdateIssueType(ctx, store.UpdateIssueTypeParams{ID: id, SpaceID: sp, Name: name, Description: in.Description})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

func (s *Service) DeleteType(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.DeleteIssueType(ctx, store.DeleteIssueTypeParams{ID: id, SpaceID: sp})
		if err != nil {
			return inUse(err, "this issue type")
		}
		if n == 0 {
			return apperr.ErrNotFound
		}
		return nil
	})
}

type PriorityInput struct {
	Space     string  `json:"space"`
	Name      *string `json:"name"`
	Color     *string `json:"color"` // #RRGGBB
	SortOrder *int32  `json:"sort_order"`
}

func (in PriorityInput) check(required bool) (*string, error) {
	if in.Color != nil && !colorRE.MatchString(*in.Color) {
		return nil, apperr.InvalidError("color must be #RRGGBB")
	}
	return checkName(in.Name, required)
}

func (s *Service) CreatePriority(ctx context.Context, m identity.Member, in PriorityInput) (uuid.UUID, error) {
	name, err := in.check(true)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		id, err = q.CreatePriority(ctx, store.CreatePriorityParams{SpaceID: sp, Name: *name, Color: in.Color, SortOrder: in.SortOrder})
		return err
	})
	return id, err
}

func (s *Service) UpdatePriority(ctx context.Context, m identity.Member, id uuid.UUID, in PriorityInput) error {
	name, err := in.check(false)
	if err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.UpdatePriority(ctx, store.UpdatePriorityParams{ID: id, SpaceID: sp, Name: name, Color: in.Color, SortOrder: in.SortOrder})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

func (s *Service) DeletePriority(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.DeletePriority(ctx, store.DeletePriorityParams{ID: id, SpaceID: sp})
		if err != nil {
			return inUse(err, "this priority")
		}
		if n == 0 {
			return apperr.ErrNotFound
		}
		return nil
	})
}
