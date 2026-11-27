package boards

import (
	"context"
	"strconv"
	"time"

	"github.com/google/uuid"

	domain "app/domain/boards"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// counts fills in how many issues each sprint has, and how many are done.
func counts(ctx context.Context, repo domain.Repository, sprints []*domain.Sprint) error {
	ids := make([]uuid.UUID, len(sprints))
	for i, s := range sprints {
		ids[i] = s.ID
	}
	rows, err := repo.SprintCounts(ctx, ids)
	for _, r := range rows {
		for _, s := range sprints {
			if s.ID == r.SprintID {
				s.Done, s.Total = r.Done, r.Total
			}
		}
	}
	return err
}

// counted reads a sprint back with its counts.
func counted(ctx context.Context, repo domain.Repository, id uuid.UUID) (*domain.Sprint, error) {
	out, err := repo.Sprint(ctx, id)
	if err != nil {
		return nil, err
	}
	return out, counts(ctx, repo, []*domain.Sprint{out})
}

// onSprint runs fn on a sprint whose board the member may edit.
func (s *Service) onSprint(ctx context.Context, m identity.Member, id uuid.UUID, fn func(Tx, *domain.Sprint) error) error {
	return s.tx(ctx, m, func(t Tx) error {
		sp, err := t.Boards().Sprint(ctx, id)
		if err != nil {
			return err
		}
		if sp.BoardID == nil {
			return apperr.ErrNotFound
		}
		if _, err := open(ctx, t, m, *sp.BoardID, spaces.Edit, true); err != nil {
			return err
		}
		return fn(t, sp)
	})
}

func (s *Service) Sprints(ctx context.Context, m identity.Member, board uuid.UUID, states []string) ([]*domain.Sprint, error) {
	out := []*domain.Sprint{}
	if len(states) == 0 {
		states = []string{"active", "future"}
	}
	err := s.onBoard(ctx, m, board, spaces.View, false, func(t Tx, _ openedBoard) error {
		sprints, err := t.Boards().Sprints(ctx, board, states)
		if err != nil {
			return err
		}
		out = append(out, sprints...)
		return counts(ctx, t.Boards(), out)
	})
	return out, err
}

// CreateSprint adds a future sprint, named "<board> Sprint N" by default.
func (s *Service) CreateSprint(ctx context.Context, m identity.Member, board uuid.UUID, in domain.SprintInput) (*domain.Sprint, error) {
	in, err := in.Prepare()
	if err != nil {
		return nil, err
	}
	var out *domain.Sprint
	err = s.onBoard(ctx, m, board, spaces.Edit, true, func(t Tx, b openedBoard) error {
		repo := t.Boards()
		if err := b.HasSprints(); err != nil {
			return err
		}
		name := ""
		if in.Name != nil {
			name = *in.Name
		} else {
			n, err := repo.CountSprints(ctx, board)
			if err != nil {
				return err
			}
			name = b.SpaceKey + " Sprint " + strconv.FormatInt(n+1, 10)
		}
		id, err := repo.CreateSprint(ctx, domain.NewSprint{BoardID: board, Name: name, Goal: domain.Blank(in.Goal), StartAt: in.StartAt, EndAt: in.EndAt})
		if err != nil {
			return err
		}
		out, err = repo.Sprint(ctx, id)
		return err
	})
	return out, err
}

func (s *Service) UpdateSprint(ctx context.Context, m identity.Member, id uuid.UUID, in domain.SprintInput) (*domain.Sprint, error) {
	in, err := in.Prepare()
	if err != nil {
		return nil, err
	}
	var out *domain.Sprint
	err = s.onSprint(ctx, m, id, func(t Tx, sp *domain.Sprint) error {
		if err := sp.CheckEditable(); err != nil {
			return err
		}
		if err := t.Boards().UpdateSprint(ctx, id, in); err != nil {
			return err
		}
		out, err = counted(ctx, t.Boards(), id)
		return err
	})
	return out, err
}

// StartSprint activates a future sprint.
func (s *Service) StartSprint(ctx context.Context, m identity.Member, id uuid.UUID, in domain.SprintInput) (*domain.Sprint, error) {
	var out *domain.Sprint
	err := s.onSprint(ctx, m, id, func(t Tx, sp *domain.Sprint) error {
		start, end, err := sp.Window(in, time.Now().UTC())
		if err != nil {
			return err
		}
		if err := t.Boards().StartSprint(ctx, id, start, end); err != nil {
			return err
		}
		out, err = counted(ctx, t.Boards(), id)
		return err
	})
	return out, err
}

// CompleteSprint closes the active sprint. Done issues stay recorded in it;
// the rest go to the backlog or another open sprint.
func (s *Service) CompleteSprint(ctx context.Context, m identity.Member, id uuid.UUID, in domain.Completion) (domain.CompleteResult, error) {
	var out domain.CompleteResult
	err := s.onSprint(ctx, m, id, func(t Tx, sp *domain.Sprint) error {
		repo := t.Boards()
		if err := sp.CheckCompletable(); err != nil {
			return err
		}
		next, err := in.Target()
		if err != nil {
			return err
		}
		if next != nil {
			target, err := repo.Sprint(ctx, *next)
			if err != nil || target.State == "closed" || target.ID == id || !target.OnBoard(*sp.BoardID) {
				return domain.ErrBadTarget
			}
		}
		settled, err := repo.SettleSprint(ctx, id)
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
				if err := repo.JoinSprint(ctx, *next, it.IssueID); err != nil {
					return err
				}
			}
		}
		if err := repo.CloseSprint(ctx, id); err != nil {
			return err
		}
		out.Sprint, err = repo.Sprint(ctx, id)
		if err != nil {
			return err
		}
		out.Sprint.Done, out.Sprint.Total = int64(out.Completed), int64(out.Completed+out.Incomplete)
		return nil
	})
	return out, err
}

// DeleteSprint removes a future sprint; its issues return to the backlog.
func (s *Service) DeleteSprint(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.onSprint(ctx, m, id, func(t Tx, sp *domain.Sprint) error {
		if err := sp.CheckDeletable(); err != nil {
			return err
		}
		return t.Boards().DeleteSprint(ctx, id)
	})
}

// AddToSprint moves issues into an open sprint, out of any other.
func (s *Service) AddToSprint(ctx context.Context, m identity.Member, id uuid.UUID, keys []string) error {
	if len(keys) == 0 || len(keys) > 100 {
		return apperr.InvalidError("issues: 1-100 keys")
	}
	return s.onSprint(ctx, m, id, func(t Tx, sp *domain.Sprint) error {
		if err := sp.CheckTakesIssues(); err != nil {
			return err
		}
		for _, k := range keys {
			issue, err := openIssue(ctx, t, m, k, spaces.Edit, true)
			if err != nil {
				return err
			}
			if issue.HierarchyLevel != 0 {
				return apperr.InvalidError(issue.Key + ": only standard issues join sprints; sub-tasks follow their parent")
			}
			if err := t.Boards().LeaveOpenSprints(ctx, issue.ID); err != nil {
				return err
			}
			if err := t.Boards().JoinSprint(ctx, id, issue.ID); err != nil {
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
	return s.onBoard(ctx, m, board, spaces.View, false, func(t Tx, _ openedBoard) error {
		for _, k := range keys {
			issue, err := openIssue(ctx, t, m, k, spaces.Edit, true)
			if err != nil {
				return err
			}
			if err := t.Boards().LeaveOpenSprints(ctx, issue.ID); err != nil {
				return err
			}
		}
		return nil
	})
}

// Backlog lists a scrum board's open sprints with their issues, then every
// other unfinished issue it matches, in rank order.
func (s *Service) Backlog(ctx context.Context, m identity.Member, id uuid.UUID) (domain.Backlog, error) {
	out := domain.Backlog{Sprints: []domain.SprintCards{}, Backlog: []domain.Card{}}
	err := s.onBoard(ctx, m, id, spaces.View, false, func(t Tx, b openedBoard) error {
		if err := b.HasSprints(); err != nil {
			return err
		}
		cols, err := t.Boards().Columns(ctx, id)
		if err != nil {
			return err
		}
		sprints, err := t.Boards().Sprints(ctx, id, []string{"active", "future"})
		if err != nil {
			return err
		}
		if err := counts(ctx, t.Boards(), sprints); err != nil {
			return err
		}
		for _, sp := range sprints {
			q := b.Criteria.Query(m)
			q.MinLevel, q.SprintID = 0, &sp.ID
			in, truncated, err := cards(ctx, t, q, cols)
			if err != nil {
				return err
			}
			out.Truncated = out.Truncated || truncated
			out.Sprints = append(out.Sprints, domain.SprintCards{Sprint: sp, Cards: in})
		}
		q := b.Criteria.Query(m)
		q.MinLevel, q.Backlog = 0, true
		rest, truncated, err := cards(ctx, t, q, cols)
		out.Backlog, out.Truncated = rest, out.Truncated || truncated
		return err
	})
	return out, err
}
