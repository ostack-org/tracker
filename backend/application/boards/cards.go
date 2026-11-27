package boards

import (
	"context"
	"slices"
	"strconv"
	"time"

	"github.com/google/uuid"

	domain "app/domain/boards"
	identity "app/domain/identity"
	issues "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// cards reads the matching cards with their columns, custom field values and
// labels, and reports whether there may be more.
func cards(ctx context.Context, t Tx, q domain.CardQuery, cols []domain.Column) ([]domain.Card, bool, error) {
	out, err := t.Boards().Cards(ctx, q)
	if err != nil {
		return nil, false, err
	}
	domain.PlaceInColumns(out, cols)
	ids := make([]uuid.UUID, len(out))
	for i, c := range out {
		ids[i] = c.ID
	}
	stored, err := t.Issues().Values(ctx, ids)
	if err != nil {
		return nil, false, err
	}
	labels, err := t.Issues().LabelsOf(ctx, ids)
	if err != nil {
		return nil, false, err
	}
	values := issues.CollectValues(stored)
	for i := range out {
		out[i].Fields = values[out[i].ID]
		out[i].Labels = labels[out[i].ID]
	}
	return out, len(out) >= int(q.Limit), nil
}

// Cards lists what the board shows: a kanban board its issues, hiding done
// ones after two weeks; a scrum board its active sprint (or ?sprint=); the
// others every matching issue, epics included.
func (s *Service) Cards(ctx context.Context, m identity.Member, id uuid.UUID, sprint *uuid.UUID) (domain.Cards, error) {
	out := domain.Cards{Cards: []domain.Card{}}
	err := s.onBoard(ctx, m, id, spaces.View, false, func(t Tx, b openedBoard) error {
		cols, err := t.Boards().Columns(ctx, id)
		if err != nil {
			return err
		}
		q := b.Criteria.Query(m)
		switch b.Type {
		case "kanban":
			since := time.Now().Add(-domain.DoneWindow)
			q.DoneSince = &since
		case "scrum":
			sp, err := shownSprint(ctx, t.Boards(), id, sprint)
			if err != nil || sp == nil {
				return err // without an active sprint the board is empty
			}
			if err := counts(ctx, t.Boards(), []*domain.Sprint{sp}); err != nil {
				return err
			}
			out.Sprint, q.SprintID = sp, &sp.ID
		default:
			q.MaxLevel = domain.AllLevels
		}
		out.Cards, out.Truncated, err = cards(ctx, t, q, cols)
		return err
	})
	return out, err
}

// shownSprint is the requested sprint of a board, or else its active one,
// which may not exist.
func shownSprint(ctx context.Context, repo domain.Repository, board uuid.UUID, requested *uuid.UUID) (*domain.Sprint, error) {
	if requested != nil {
		sp, err := repo.Sprint(ctx, *requested)
		if err != nil {
			return nil, err
		}
		if !sp.OnBoard(board) {
			return nil, apperr.ErrNotFound
		}
		return sp, nil
	}
	active, err := repo.Sprints(ctx, board, []string{"active"})
	if err != nil || len(active) == 0 {
		return nil, err
	}
	return active[0], nil
}

// Move drags a card: into a column, which runs the workflow transition to
// one of the column's statuses, and to a place in the ranking.
func (s *Service) Move(ctx context.Context, m identity.Member, id uuid.UUID, in domain.MoveCard) (issues.Issue, error) {
	var target []uuid.UUID
	var current uuid.UUID
	err := s.onBoard(ctx, m, id, spaces.View, false, func(t Tx, _ openedBoard) error {
		r, err := openIssue(ctx, t, m, in.Issue, spaces.Edit, true)
		if err != nil {
			return err
		}
		current = r.StatusID
		if in.Column == nil {
			return nil
		}
		target, err = columnStatuses(ctx, t.Boards(), id, *in.Column)
		return err
	})
	if err != nil {
		return issues.Issue{}, err
	}
	if in.Column != nil && !slices.Contains(target, current) {
		if err := s.transitionInto(ctx, m, in.Issue, target); err != nil {
			return issues.Issue{}, err
		}
	}
	if in.Before != "" || in.After != "" {
		if err := s.Rank(ctx, m, domain.RankRequest{Issues: []string{in.Issue}, Before: in.Before, After: in.After}); err != nil {
			return issues.Issue{}, err
		}
	}
	return s.issues.Get(ctx, m, in.Issue)
}

func (s *Service) transitionInto(ctx context.Context, m identity.Member, key string, statuses []uuid.UUID) error {
	available, err := s.issues.Transitions(ctx, m, key)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(available, func(t issues.Transition) bool { return slices.Contains(statuses, t.ToStatus.ID) })
	if i < 0 {
		return apperr.InvalidError("the workflow has no transition into that column")
	}
	_, err = s.issues.Transition(ctx, m, key, issues.TransitionRequest{Transition: available[i].ID.String()})
	return err
}

func (s *Service) Search(ctx context.Context, m identity.Member, in domain.SearchRequest) (domain.SearchResult, error) {
	out := domain.SearchResult{Issues: []domain.Card{}}
	limit, offset, err := in.Page()
	if err != nil {
		return out, err
	}
	err = s.tx(ctx, m, func(t Tx) error {
		criteria, err := domain.Normalize(ctx, t.Boards(), in.Criteria)
		if err != nil {
			return err
		}
		q := criteria.Query(m)
		q.MaxLevel = domain.AllLevels
		q.Recent = in.Order != "rank"
		q.Limit, q.Offset = int32(limit+1), int32(offset)
		found, _, err := cards(ctx, t, q, nil)
		if err != nil {
			return err
		}
		if len(found) > limit {
			found = found[:limit]
			next := strconv.Itoa(offset + limit)
			out.Next = &next
		}
		out.Issues = found
		return nil
	})
	return out, err
}
