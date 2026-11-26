package boards

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"app/identity"
	"app/issues"
	"app/platform/apperr"
	"app/platform/db/store"
	"app/spaces"
)

// Sprints run on scrum boards. Like Jira, a board has at most one active
// sprint; an issue belongs to at most one open sprint, and unfinished issues
// leave a sprint when it completes.

const defaultSprintLength = 14 * 24 * time.Hour

type Sprint struct {
	ID          uuid.UUID  `json:"id"`
	BoardID     *uuid.UUID `json:"board_id"`
	Name        string     `json:"name"`
	Goal        *string    `json:"goal"`
	State       string     `json:"state"` // future, active, closed
	StartAt     *time.Time `json:"start_at"`
	EndAt       *time.Time `json:"end_at"`
	ActivatedAt *time.Time `json:"activated_at"`
	CompletedAt *time.Time `json:"completed_at"`
	Done        int64      `json:"done_count"`
	Total       int64      `json:"issue_count"`
}

func sprintView(r store.GetSprintRow) *Sprint {
	return &Sprint{ID: r.ID, BoardID: r.OriginBoardID, Name: r.Name, Goal: r.Goal, State: r.State,
		StartAt: r.StartAt, EndAt: r.EndAt, ActivatedAt: r.ActivatedAt, CompletedAt: r.CompletedAt}
}

func counts(ctx context.Context, q *store.Queries, sps []*Sprint) error {
	ids := make([]uuid.UUID, len(sps))
	for i, s := range sps {
		ids[i] = s.ID
	}
	rows, err := q.SprintCounts(ctx, ids)
	for _, r := range rows {
		for _, s := range sps {
			if s.ID == r.SprintID {
				s.Done, s.Total = r.Done, r.Total
			}
		}
	}
	return err
}

// sprint loads a sprint with its board, checking the caller's level there.
func sprint(ctx context.Context, q *store.Queries, m identity.Member, id uuid.UUID, need spaces.Level, write bool) (store.GetSprintRow, board, error) {
	r, err := q.GetSprint(ctx, id)
	if err != nil {
		return r, board{}, err
	}
	if r.OriginBoardID == nil {
		return r, board{}, apperr.ErrNotFound
	}
	b, err := open(ctx, q, m, *r.OriginBoardID, need, write)
	return r, b, err
}

func scrum(b board) error {
	if b.Type != "scrum" {
		return apperr.InvalidError("only scrum boards have sprints")
	}
	return nil
}

func (s *Service) Sprints(ctx context.Context, m identity.Member, board uuid.UUID, states []string) ([]*Sprint, error) {
	out := []*Sprint{}
	if len(states) == 0 {
		states = []string{"active", "future"}
	}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		if _, err := open(ctx, q, m, board, spaces.View, false); err != nil {
			return err
		}
		rows, err := q.ListSprints(ctx, store.ListSprintsParams{OriginBoardID: &board, States: states})
		if err != nil {
			return err
		}
		for _, r := range rows {
			out = append(out, sprintView(store.GetSprintRow(r)))
		}
		return counts(ctx, q, out)
	})
	return out, err
}

type SprintInput struct {
	Name    *string    `json:"name"`
	Goal    *string    `json:"goal"`
	StartAt *time.Time `json:"start_at"`
	EndAt   *time.Time `json:"end_at"`
}

func (in *SprintInput) check() error {
	if in.Name != nil {
		n, err := checkName(*in.Name)
		if err != nil {
			return err
		}
		in.Name = &n
	}
	if in.Goal != nil {
		g := strings.TrimSpace(*in.Goal)
		if len(g) > 2000 {
			return apperr.InvalidError("goal: at most 2000 characters")
		}
		in.Goal = &g
	}
	if in.StartAt != nil && in.EndAt != nil && !in.EndAt.After(*in.StartAt) {
		return apperr.InvalidError("end_at must be after start_at")
	}
	return nil
}

// CreateSprint adds a future sprint, named "<board> Sprint N" by default.
func (s *Service) CreateSprint(ctx context.Context, m identity.Member, board uuid.UUID, in SprintInput) (*Sprint, error) {
	if err := in.check(); err != nil {
		return nil, err
	}
	var out *Sprint
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, board, spaces.Edit, true)
		if err != nil {
			return err
		}
		if err := scrum(b); err != nil {
			return err
		}
		name := ""
		if in.Name != nil {
			name = *in.Name
		} else {
			n, err := q.CountBoardSprints(ctx, &board)
			if err != nil {
				return err
			}
			name = b.SpaceKey + " Sprint " + strconv.FormatInt(n+1, 10)
		}
		id, err := q.CreateSprint(ctx, store.CreateSprintParams{OriginBoardID: &board, Name: name, Goal: blank(in.Goal), StartAt: in.StartAt, EndAt: in.EndAt})
		if err != nil {
			return err
		}
		r, err := q.GetSprint(ctx, id)
		out = sprintView(r)
		return err
	})
	return out, err
}

func (s *Service) UpdateSprint(ctx context.Context, m identity.Member, id uuid.UUID, in SprintInput) (*Sprint, error) {
	if err := in.check(); err != nil {
		return nil, err
	}
	var out *Sprint
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := sprint(ctx, q, m, id, spaces.Edit, true)
		if err != nil {
			return err
		}
		if r.State == "closed" {
			return apperr.ConflictError("a completed sprint cannot change")
		}
		if err := q.UpdateSprint(ctx, store.UpdateSprintParams{ID: id, Name: in.Name, Goal: in.Goal, StartAt: in.StartAt, EndAt: in.EndAt}); err != nil {
			return err
		}
		r, err = q.GetSprint(ctx, id)
		out = sprintView(r)
		if err != nil {
			return err
		}
		return counts(ctx, q, []*Sprint{out})
	})
	return out, err
}

// StartSprint activates a future sprint, by default for two weeks from now.
func (s *Service) StartSprint(ctx context.Context, m identity.Member, id uuid.UUID, in SprintInput) (*Sprint, error) {
	var out *Sprint
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := sprint(ctx, q, m, id, spaces.Edit, true)
		if err != nil {
			return err
		}
		if r.State != "future" {
			return apperr.ConflictError("only a future sprint can start")
		}
		start, end := time.Now().UTC(), (*time.Time)(nil)
		if in.StartAt != nil {
			start = *in.StartAt
		} else if r.StartAt != nil {
			start = *r.StartAt
		}
		if in.EndAt != nil {
			end = in.EndAt
		} else if r.EndAt != nil && r.EndAt.After(start) {
			end = r.EndAt
		} else {
			e := start.Add(defaultSprintLength)
			end = &e
		}
		if !end.After(start) {
			return apperr.InvalidError("end_at must be after start_at")
		}
		if err := q.StartSprint(ctx, store.StartSprintParams{ID: id, StartAt: &start, EndAt: end}); err != nil {
			return err
		}
		r, err = q.GetSprint(ctx, id)
		out = sprintView(r)
		if err != nil {
			return err
		}
		return counts(ctx, q, []*Sprint{out})
	})
	return out, err
}

type CompleteInput struct {
	MoveTo string `json:"move_to"` // "backlog" (default) or a future sprint's id
}

type CompleteResult struct {
	Sprint     *Sprint `json:"sprint"`
	Completed  int     `json:"completed"`
	Incomplete int     `json:"incomplete"`
}

// CompleteSprint closes the active sprint. Done issues stay recorded in it;
// the rest go to the backlog or another open sprint.
func (s *Service) CompleteSprint(ctx context.Context, m identity.Member, id uuid.UUID, in CompleteInput) (CompleteResult, error) {
	var out CompleteResult
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := sprint(ctx, q, m, id, spaces.Edit, true)
		if err != nil {
			return err
		}
		if r.State != "active" {
			return apperr.ConflictError("only the active sprint can complete")
		}
		var next *uuid.UUID
		if in.MoveTo != "" && in.MoveTo != "backlog" {
			n, err := uuid.Parse(in.MoveTo)
			if err != nil {
				return apperr.InvalidError(`move_to must be "backlog" or a sprint id`)
			}
			ns, err := q.GetSprint(ctx, n)
			if err != nil || ns.State == "closed" || ns.ID == id || ns.OriginBoardID == nil || *ns.OriginBoardID != *r.OriginBoardID {
				return apperr.InvalidError("move_to must be an open sprint on the same board")
			}
			next = &n
		}
		settled, err := q.SettleSprint(ctx, id)
		if err != nil {
			return err
		}
		for _, it := range settled {
			if it.Done {
				out.Completed++
				continue
			}
			out.Incomplete++
			if next != nil {
				if err := q.JoinSprint(ctx, store.JoinSprintParams{SprintID: *next, IssueID: it.IssueID}); err != nil {
					return err
				}
			}
		}
		if err := q.CloseSprint(ctx, id); err != nil {
			return err
		}
		r, err = q.GetSprint(ctx, id)
		out.Sprint = sprintView(r)
		out.Sprint.Done, out.Sprint.Total = int64(out.Completed), int64(out.Completed+out.Incomplete)
		return err
	})
	return out, err
}

// DeleteSprint removes a future sprint; its issues return to the backlog.
func (s *Service) DeleteSprint(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := sprint(ctx, q, m, id, spaces.Edit, true)
		if err != nil {
			return err
		}
		if r.State != "future" {
			return apperr.ConflictError("only a future sprint can be deleted")
		}
		return q.DeleteSprint(ctx, id)
	})
}

// AddToSprint moves issues into an open sprint, out of any other.
func (s *Service) AddToSprint(ctx context.Context, m identity.Member, id uuid.UUID, keys []string) error {
	if len(keys) == 0 || len(keys) > 100 {
		return apperr.InvalidError("issues: 1-100 keys")
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := sprint(ctx, q, m, id, spaces.Edit, true)
		if err != nil {
			return err
		}
		if r.State == "closed" {
			return apperr.ConflictError("a completed sprint cannot take issues")
		}
		for _, k := range keys {
			is, _, err := issues.Open(ctx, q, m, k, spaces.Edit, true)
			if err != nil {
				return err
			}
			if is.HierarchyLevel != 0 {
				return apperr.InvalidError(is.Key + ": only standard issues join sprints; sub-tasks follow their parent")
			}
			if err := q.LeaveOpenSprints(ctx, is.ID); err != nil {
				return err
			}
			if err := q.JoinSprint(ctx, store.JoinSprintParams{SprintID: id, IssueID: is.ID}); err != nil {
				return err
			}
		}
		return nil
	})
}

// ToBacklog takes issues out of their open sprints.
func (s *Service) ToBacklog(ctx context.Context, m identity.Member, board uuid.UUID, keys []string) error {
	if len(keys) == 0 || len(keys) > 100 {
		return apperr.InvalidError("issues: 1-100 keys")
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		if _, err := open(ctx, q, m, board, spaces.View, false); err != nil {
			return err
		}
		for _, k := range keys {
			is, _, err := issues.Open(ctx, q, m, k, spaces.Edit, true)
			if err != nil {
				return err
			}
			if err := q.LeaveOpenSprints(ctx, is.ID); err != nil {
				return err
			}
		}
		return nil
	})
}

type SprintCards struct {
	Sprint *Sprint `json:"sprint"`
	Cards  []Card  `json:"cards"`
}

type Backlog struct {
	Sprints   []SprintCards `json:"sprints"`
	Backlog   []Card        `json:"backlog"`
	Truncated bool          `json:"truncated"`
}

// Backlog lists a scrum board's open sprints with their issues, then every
// other unfinished issue it matches, in rank order.
func (s *Service) Backlog(ctx context.Context, m identity.Member, id uuid.UUID) (Backlog, error) {
	out := Backlog{Sprints: []SprintCards{}, Backlog: []Card{}}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		b, err := open(ctx, q, m, id, spaces.View, false)
		if err != nil {
			return err
		}
		if err := scrum(b); err != nil {
			return err
		}
		cols, err := columns(ctx, q, id)
		if err != nil {
			return err
		}
		rows, err := q.ListSprints(ctx, store.ListSprintsParams{OriginBoardID: &id, States: []string{"active", "future"}})
		if err != nil {
			return err
		}
		sps := make([]*Sprint, len(rows))
		for i, r := range rows {
			sps[i] = sprintView(store.GetSprintRow(r))
		}
		if err := counts(ctx, q, sps); err != nil {
			return err
		}
		for _, sp := range sps {
			p := b.criteria.params(m)
			p.MinLevel, p.SprintID = 0, &sp.ID
			cs, trunc, err := cards(ctx, q, p, cols)
			if err != nil {
				return err
			}
			out.Truncated = out.Truncated || trunc
			out.Sprints = append(out.Sprints, SprintCards{sp, cs})
		}
		p := b.criteria.params(m)
		p.MinLevel, p.Backlog = 0, true
		cs, trunc, err := cards(ctx, q, p, cols)
		out.Backlog, out.Truncated = cs, out.Truncated || trunc
		return err
	})
	return out, err
}
