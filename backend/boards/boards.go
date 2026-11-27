// Package boards serves agile boards: columns mapped to statuses, sprints,
// the backlog and ranking.
//
// A board has a home space, which decides who may see and configure it, and
// criteria choosing its issues, which may span several spaces. Callers only
// ever see issues they could see anyway.
package boards

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/identity"
	"app/issues"
	"app/platform/apperr"
	"app/platform/db"
	"app/platform/db/store"
	"app/spaces"
)

// Kanban boards hide done issues after this long, as Jira does.
const doneWindow = 14 * 24 * time.Hour

var boardTypes = []string{"kanban", "scrum", "list", "calendar", "timeline"}

type Service struct {
	pool   *pgxpool.Pool
	issues *issues.Service
}

func New(pool *pgxpool.Pool, is *issues.Service) *Service { return &Service{pool: pool, issues: is} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(*store.Queries) error) error {
	return db.InTenant(ctx, s.pool, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		return apperr.DBErr(fn(q))
	})
}

type Status struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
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

// Settings are a board's display choices.
type Settings struct {
	// What cards show under the title: priority, due_date, start_date,
	// parent, labels or custom field ids. Nil means the default set.
	CardFields []string `json:"card_fields"`
}

var defaultCardFields = []string{"priority", "due_date", "parent"}

// loadSettings falls back to the default card fields, plus story points
// while the organization has that field.
func loadSettings(ctx context.Context, q *store.Queries, raw []byte) (Settings, error) {
	var st Settings
	_ = json.Unmarshal(raw, &st)
	if st.CardFields != nil {
		return st, nil
	}
	st.CardFields = slices.Clone(defaultCardFields)
	id, err := q.StoryPointsField(ctx)
	if err == nil {
		st.CardFields = append(st.CardFields, id.String())
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return st, err
	}
	return st, nil
}

type Summary struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Type  string    `json:"type"`
	Space string    `json:"space"`
}

type board struct {
	store.GetBoardRow
	access   spaces.Access
	criteria stored
}

// open loads a board and checks the caller's level in its home space.
func open(ctx context.Context, q *store.Queries, m identity.Member, id uuid.UUID, need spaces.Level, write bool) (board, error) {
	r, err := q.GetBoard(ctx, id)
	if err != nil {
		return board{}, err
	}
	a, err := spaces.Check(ctx, q, m, r.SpaceKey, need, write)
	if err != nil {
		return board{}, err
	}
	c, err := load(ctx, q, r.Criteria)
	return board{r, a, c}, err
}

func columns(ctx context.Context, q *store.Queries, id uuid.UUID) ([]Column, error) {
	cols, err := q.ListColumns(ctx, id)
	if err != nil {
		return nil, err
	}
	maps, err := q.ListColumnStatuses(ctx, id)
	if err != nil {
		return nil, err
	}
	out := make([]Column, len(cols))
	for i, c := range cols {
		out[i] = Column{ID: c.ID, Name: c.Name, WipMin: c.WipMin, WipMax: c.WipMax, Statuses: []Status{}}
		for _, s := range maps {
			if s.ColumnID == c.ID {
				out[i].Statuses = append(out[i].Statuses, Status{s.ID, s.Name, s.Category})
			}
		}
	}
	return out, nil
}

func view(ctx context.Context, q *store.Queries, b board) (Board, error) {
	cols, err := columns(ctx, q, b.ID)
	if err != nil {
		return Board{}, err
	}
	st, err := loadSettings(ctx, q, b.Settings)
	return Board{ID: b.ID, Name: b.Name, Type: b.Type, Space: b.SpaceKey, Request: b.Request,
		Criteria: b.criteria.Criteria, Columns: cols, Settings: st, Permission: b.access.Level}, err
}

func (s *Service) List(ctx context.Context, m identity.Member, spaceKey string) ([]Summary, error) {
	out := []Summary{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		var space *uuid.UUID
		if spaceKey != "" {
			a, err := spaces.Check(ctx, q, m, spaceKey, spaces.View, false)
			if err != nil {
				return err
			}
			space = &a.ID
		}
		rows, err := q.ListBoards(ctx, space)
		for _, r := range rows {
			out = append(out, Summary{r.ID, r.Name, r.Type, r.SpaceKey})
		}
		return err
	})
	return out, err
}

func (s *Service) Get(ctx context.Context, m identity.Member, id uuid.UUID) (Board, error) {
	var out Board
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, id, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = view(ctx, q, b)
		return err
	})
	return out, err
}

type CreateInput struct {
	Name     string    `json:"name"`
	Type     string    `json:"type"`  // kanban (default), scrum, list, calendar, timeline
	Space    string    `json:"space"` // home space key
	Request  *string   `json:"request"`
	Criteria *Criteria `json:"criteria"` // default: every issue in the home space
}

func checkName(n string) (string, error) {
	if n = strings.TrimSpace(n); n == "" || len([]rune(n)) > 80 {
		return "", apperr.InvalidError("name must be 1-80 characters")
	}
	return n, nil
}

// Create makes a board with one column per status its spaces can use.
func (s *Service) Create(ctx context.Context, m identity.Member, in CreateInput) (Board, error) {
	name, err := checkName(in.Name)
	if err != nil {
		return Board{}, err
	}
	if in.Type == "" {
		in.Type = "kanban"
	}
	if !slices.Contains(boardTypes, in.Type) {
		return Board{}, apperr.InvalidError("type must be one of " + strings.Join(boardTypes, ", "))
	}
	var out Board
	err = s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, in.Space, spaces.Edit, true)
		if err != nil {
			return err
		}
		c := Criteria{Spaces: []string{a.Key}}
		if in.Criteria != nil {
			c = *in.Criteria
		}
		st, err := normalize(ctx, q, c)
		if err != nil {
			return err
		}
		raw, err := json.Marshal(st)
		if err != nil {
			return err
		}
		f, err := q.CreateFilter(ctx, store.CreateFilterParams{Name: name, Request: blank(in.Request), Criteria: raw,
			Sharing: []byte(`[{"type":"board"}]`)})
		if err != nil {
			return err
		}
		id, err := q.CreateBoard(ctx, store.CreateBoardParams{SpaceID: &a.ID, FilterID: &f, Name: name, Type: in.Type})
		if err != nil {
			return err
		}
		ids := st.SpaceIDs
		if len(ids) == 0 {
			ids = []uuid.UUID{a.ID}
		}
		statuses, err := q.BoardStatuses(ctx, ids)
		if err != nil {
			return err
		}
		for i, st := range statuses {
			col, err := q.CreateColumn(ctx, store.CreateColumnParams{BoardID: id, Name: st.Name, Position: int32(i)})
			if err != nil {
				return err
			}
			if err := q.MapColumnStatus(ctx, store.MapColumnStatusParams{BoardID: id, ColumnID: col, StatusID: st.ID}); err != nil {
				return err
			}
		}
		b, err := open(ctx, q, m, id, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = view(ctx, q, b)
		return err
	})
	return out, err
}

type UpdateInput struct {
	Name     *string   `json:"name"`
	Request  *string   `json:"request"`
	Criteria *Criteria `json:"criteria"`
	Settings *Settings `json:"settings"`
}

// Update renames a board or changes what it shows. Space administrators only.
func (s *Service) Update(ctx context.Context, m identity.Member, id uuid.UUID, in UpdateInput) (Board, error) {
	var out Board
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, id, spaces.Admin, true)
		if err != nil {
			return err
		}
		if in.Name != nil {
			n, err := checkName(*in.Name)
			if err != nil {
				return err
			}
			if err := q.RenameBoard(ctx, store.RenameBoardParams{ID: id, Name: n}); err != nil {
				return err
			}
		}
		if in.Settings != nil {
			cf := in.Settings.CardFields
			if cf == nil {
				cf = []string{}
			}
			if len(cf) > 20 || slices.ContainsFunc(cf, func(k string) bool { return k == "" || len(k) > 64 }) {
				return apperr.InvalidError("card_fields takes up to 20 field keys")
			}
			raw, err := json.Marshal(Settings{CardFields: cf})
			if err != nil {
				return err
			}
			if err := q.SetBoardSettings(ctx, store.SetBoardSettingsParams{ID: id, Settings: raw}); err != nil {
				return err
			}
		}
		if in.Criteria != nil && b.FilterID != nil {
			st, err := normalize(ctx, q, *in.Criteria)
			if err != nil {
				return err
			}
			raw, err := json.Marshal(st)
			if err != nil {
				return err
			}
			req := b.Request
			if in.Request != nil {
				req = blank(in.Request)
			}
			if err := q.UpdateFilterCriteria(ctx, store.UpdateFilterCriteriaParams{ID: *b.FilterID, Request: req, Criteria: raw}); err != nil {
				return err
			}
		}
		b, err = open(ctx, q, m, id, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = view(ctx, q, b)
		return err
	})
	return out, err
}

func (s *Service) Delete(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		if _, err := open(ctx, q, m, id, spaces.Admin, true); err != nil {
			return err
		}
		return q.DeleteBoard(ctx, id)
	})
}

type ColumnInput struct {
	Name     string   `json:"name"`
	Statuses []string `json:"statuses"` // status names or ids
	WipMin   *int32   `json:"wip_min"`
	WipMax   *int32   `json:"wip_max"`
}

// SetColumns replaces the board's columns. A status sits in at most one
// column; unmapped statuses do not show.
func (s *Service) SetColumns(ctx context.Context, m identity.Member, id uuid.UUID, in []ColumnInput) (Board, error) {
	if len(in) == 0 || len(in) > 30 {
		return Board{}, apperr.InvalidError("a board needs 1-30 columns")
	}
	var out Board
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, id, spaces.Admin, true)
		if err != nil {
			return err
		}
		ids := b.criteria.SpaceIDs
		if len(ids) == 0 && b.SpaceID != nil {
			ids = []uuid.UUID{*b.SpaceID}
		}
		known, err := q.BoardStatuses(ctx, ids)
		if err != nil {
			return err
		}
		if err := q.DeleteColumns(ctx, id); err != nil {
			return err
		}
		used := map[uuid.UUID]bool{}
		for i, c := range in {
			name, err := checkName(c.Name)
			if err != nil {
				return err
			}
			if (c.WipMin != nil && *c.WipMin < 0) || (c.WipMax != nil && *c.WipMax < 1) ||
				(c.WipMin != nil && c.WipMax != nil && *c.WipMin > *c.WipMax) {
				return apperr.InvalidError("column " + name + ": WIP limits must satisfy 0 <= min <= max, max >= 1")
			}
			col, err := q.CreateColumn(ctx, store.CreateColumnParams{BoardID: id, Name: name, Position: int32(i), WipMin: c.WipMin, WipMax: c.WipMax})
			if err != nil {
				return err
			}
			for _, ref := range c.Statuses {
				j := slices.IndexFunc(known, func(s store.BoardStatusesRow) bool {
					return s.ID.String() == ref || strings.EqualFold(s.Name, ref)
				})
				if j < 0 {
					return apperr.InvalidError("unknown status " + ref)
				}
				st := known[j]
				if used[st.ID] {
					return apperr.InvalidError("status " + st.Name + " is in two columns")
				}
				used[st.ID] = true
				if err := q.MapColumnStatus(ctx, store.MapColumnStatusParams{BoardID: id, ColumnID: col, StatusID: st.ID}); err != nil {
					return err
				}
			}
		}
		out, err = view(ctx, q, b)
		return err
	})
	return out, err
}

// --- cards ---

type Card struct {
	ID             uuid.UUID      `json:"id"`
	Key            string         `json:"key"`
	Title          string         `json:"title"`
	Type           string         `json:"type"`
	HierarchyLevel int32          `json:"hierarchy_level"`
	Status         Status         `json:"status"`
	ColumnID       *uuid.UUID     `json:"column_id"` // nil when the status is unmapped
	Priority       *string        `json:"priority"`
	PriorityColor  *string        `json:"priority_color"`
	Assignee       *spaces.Person `json:"assignee"`
	Parent         *ParentRef     `json:"parent"`
	SprintID       *uuid.UUID     `json:"sprint_id"`
	StartDate      *string        `json:"start_date"`
	DueDate        *string        `json:"due_date"`
	Rank           string         `json:"rank"`
	Version        int32          `json:"version"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	ResolvedAt     *time.Time     `json:"resolved_at"`
	Labels         []string       `json:"labels,omitempty"`
	Fields         map[string]any `json:"fields,omitempty"` // custom field values
}

type ParentRef struct {
	Key   string `json:"key"`
	Title string `json:"title"`
}

type Cards struct {
	Cards     []Card  `json:"cards"`
	Sprint    *Sprint `json:"sprint,omitempty"` // scrum boards: the sprint shown
	Truncated bool    `json:"truncated"`
}

func date(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.Format("2006-01-02")
	return &s
}

func cards(ctx context.Context, q *store.Queries, p store.BoardCardsParams, cols []Column) ([]Card, bool, error) {
	rows, err := q.BoardCards(ctx, p)
	if err != nil {
		return nil, false, err
	}
	where := map[uuid.UUID]uuid.UUID{}
	for _, c := range cols {
		for _, s := range c.Statuses {
			where[s.ID] = c.ID
		}
	}
	out := make([]Card, 0, len(rows))
	for _, r := range rows {
		c := Card{ID: r.ID, Key: r.Key, Title: r.Title, Type: r.TypeName, HierarchyLevel: r.HierarchyLevel,
			Status: Status{r.StatusID, r.StatusName, r.StatusCategory}, Priority: r.PriorityName, PriorityColor: r.PriorityColor,
			SprintID: r.SprintID, StartDate: date(r.StartDate), DueDate: date(r.DueDate), Rank: r.Rank, Version: r.Version,
			CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ResolvedAt: r.ResolvedAt}
		if col, ok := where[r.StatusID]; ok {
			c.ColumnID = &col
		}
		if r.AssigneeID != nil {
			c.Assignee = &spaces.Person{ID: *r.AssigneeID, DisplayName: deref(r.AssigneeName)}
		}
		if r.ParentNumber != nil {
			c.Parent = &ParentRef{deref(r.ParentSpaceKey) + "-" + strconv.FormatInt(*r.ParentNumber, 10), deref(r.ParentTitle)}
		}
		out = append(out, c)
	}
	ids := make([]uuid.UUID, len(out))
	for i, c := range out {
		ids[i] = c.ID
	}
	vals, err := issues.FieldValues(ctx, q, ids)
	if err != nil {
		return nil, false, err
	}
	labels, err := q.LabelsForIssues(ctx, ids)
	if err != nil {
		return nil, false, err
	}
	at := make(map[uuid.UUID]int, len(out))
	for i := range out {
		out[i].Fields = vals[out[i].ID]
		at[out[i].ID] = i
	}
	for _, l := range labels {
		if i, ok := at[l.IssueID]; ok {
			out[i].Labels = append(out[i].Labels, l.Name)
		}
	}
	return out, len(rows) >= int(p.Lim), nil
}

// Cards lists what the board shows: a kanban board its issues, hiding done
// ones after two weeks; a scrum board its active sprint (or ?sprint=); the
// others every matching issue, epics included.
func (s *Service) Cards(ctx context.Context, m identity.Member, id uuid.UUID, sprint *uuid.UUID) (Cards, error) {
	out := Cards{Cards: []Card{}}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, id, spaces.View, false)
		if err != nil {
			return err
		}
		cols, err := columns(ctx, q, id)
		if err != nil {
			return err
		}
		p := b.criteria.params(m)
		switch b.Type {
		case "kanban":
			since := time.Now().Add(-doneWindow)
			p.DoneSince = &since
		case "scrum":
			var sp *Sprint
			if sprint != nil {
				r, err := q.GetSprint(ctx, *sprint)
				if err != nil {
					return err
				}
				if r.OriginBoardID == nil || *r.OriginBoardID != id {
					return apperr.ErrNotFound
				}
				sp = sprintView(r)
			} else {
				rows, err := q.ListSprints(ctx, store.ListSprintsParams{OriginBoardID: &id, States: []string{"active"}})
				if err != nil {
					return err
				}
				if len(rows) == 0 {
					return nil // no active sprint: an empty board
				}
				sp = sprintView(store.GetSprintRow(rows[0]))
			}
			if err := counts(ctx, q, []*Sprint{sp}); err != nil {
				return err
			}
			out.Sprint, p.SprintID = sp, &sp.ID
		default:
			p.MaxLevel = 10
		}
		out.Cards, out.Truncated, err = cards(ctx, q, p, cols)
		return err
	})
	return out, err
}

type MoveInput struct {
	Issue  string     `json:"issue"`
	Column *uuid.UUID `json:"column"` // transitions the issue when its status is in another column
	Before string     `json:"before"` // issue key to rank above
	After  string     `json:"after"`  // issue key to rank below
}

// Move drags a card: into a column, which runs the workflow transition to
// one of the column's statuses, and to a place in the ranking.
func (s *Service) Move(ctx context.Context, m identity.Member, id uuid.UUID, in MoveInput) (issues.Issue, error) {
	var target []uuid.UUID
	var current uuid.UUID
	err := s.tx(ctx, m, func(q *store.Queries) error {
		if _, err := open(ctx, q, m, id, spaces.View, false); err != nil {
			return err
		}
		r, _, err := issues.Open(ctx, q, m, in.Issue, spaces.Edit, true)
		if err != nil {
			return err
		}
		current = r.StatusID
		if in.Column == nil {
			return nil
		}
		cols, err := columns(ctx, q, id)
		if err != nil {
			return err
		}
		i := slices.IndexFunc(cols, func(c Column) bool { return c.ID == *in.Column })
		if i < 0 {
			return apperr.InvalidError("no such column on this board")
		}
		for _, st := range cols[i].Statuses {
			target = append(target, st.ID)
		}
		return nil
	})
	if err != nil {
		return issues.Issue{}, err
	}
	if in.Column != nil && !slices.Contains(target, current) {
		ts, err := s.issues.Transitions(ctx, m, in.Issue)
		if err != nil {
			return issues.Issue{}, err
		}
		i := slices.IndexFunc(ts, func(t issues.Transition) bool { return slices.Contains(target, t.ToStatus.ID) })
		if i < 0 {
			return issues.Issue{}, apperr.InvalidError("the workflow has no transition into that column")
		}
		if _, err := s.issues.Transition(ctx, m, in.Issue, issues.TransitionInput{Transition: ts[i].ID.String()}); err != nil {
			return issues.Issue{}, err
		}
	}
	if in.Before != "" || in.After != "" {
		if err := s.Rank(ctx, m, RankInput{Issues: []string{in.Issue}, Before: in.Before, After: in.After}); err != nil {
			return issues.Issue{}, err
		}
	}
	return s.issues.Get(ctx, m, in.Issue)
}

func blank(s *string) *string {
	if s == nil {
		return nil
	}
	if t := strings.TrimSpace(*s); t != "" {
		return &t
	}
	return nil
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
