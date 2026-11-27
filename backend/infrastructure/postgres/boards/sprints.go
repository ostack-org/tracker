package boards

import (
	"context"
	"time"

	"github.com/google/uuid"

	domain "app/domain/boards"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/apperr"
)

func sprint(s store.GetSprintRow) *domain.Sprint {
	return &domain.Sprint{ID: s.ID, BoardID: s.OriginBoardID, Name: s.Name, Goal: s.Goal, State: s.State,
		StartAt: s.StartAt, EndAt: s.EndAt, ActivatedAt: s.ActivatedAt, CompletedAt: s.CompletedAt}
}

func (r repository) Sprint(ctx context.Context, id uuid.UUID) (*domain.Sprint, error) {
	s, err := r.q.GetSprint(ctx, id)
	if err != nil {
		return nil, db.MapError(err)
	}
	return sprint(s), nil
}

func (r repository) Sprints(ctx context.Context, board uuid.UUID, states []string) ([]*domain.Sprint, error) {
	rows, err := r.q.ListSprints(ctx, store.ListSprintsParams{OriginBoardID: &board, States: states})
	var out []*domain.Sprint
	for _, s := range rows {
		out = append(out, sprint(store.GetSprintRow(s)))
	}
	return out, err
}

func (r repository) SprintCounts(ctx context.Context, ids []uuid.UUID) ([]domain.SprintCount, error) {
	rows, err := r.q.SprintCounts(ctx, ids)
	var out []domain.SprintCount
	for _, c := range rows {
		out = append(out, domain.SprintCount{SprintID: c.SprintID, Done: c.Done, Total: c.Total})
	}
	return out, err
}

func (r repository) CountSprints(ctx context.Context, board uuid.UUID) (int64, error) {
	return r.q.CountBoardSprints(ctx, &board)
}

func (r repository) CreateSprint(ctx context.Context, s domain.NewSprint) (uuid.UUID, error) {
	return r.q.CreateSprint(ctx, store.CreateSprintParams{OriginBoardID: &s.BoardID, Name: s.Name, Goal: s.Goal, StartAt: s.StartAt, EndAt: s.EndAt})
}

func (r repository) UpdateSprint(ctx context.Context, id uuid.UUID, in domain.SprintInput) error {
	return r.q.UpdateSprint(ctx, store.UpdateSprintParams{ID: id, Name: in.Name, Goal: in.Goal, StartAt: in.StartAt, EndAt: in.EndAt})
}

func (r repository) StartSprint(ctx context.Context, id uuid.UUID, start, end time.Time) error {
	return r.q.StartSprint(ctx, store.StartSprintParams{ID: id, StartAt: &start, EndAt: &end})
}

func (r repository) SettleSprint(ctx context.Context, id uuid.UUID) ([]domain.Settled, error) {
	rows, err := r.q.SettleSprint(ctx, id)
	var out []domain.Settled
	for _, s := range rows {
		out = append(out, domain.Settled{IssueID: s.IssueID, Done: s.Done})
	}
	return out, err
}

func (r repository) CloseSprint(ctx context.Context, id uuid.UUID) error {
	return r.q.CloseSprint(ctx, id)
}

func (r repository) DeleteSprint(ctx context.Context, id uuid.UUID) error {
	return r.q.DeleteSprint(ctx, id)
}

func (r repository) JoinSprint(ctx context.Context, sprint, issue uuid.UUID) error {
	return r.q.JoinSprint(ctx, store.JoinSprintParams{SprintID: sprint, IssueID: issue})
}

func (r repository) LeaveOpenSprints(ctx context.Context, issue uuid.UUID) error {
	return r.q.LeaveOpenSprints(ctx, issue)
}

// --- ranks ---

func (r repository) Rank(ctx context.Context, issue uuid.UUID) (string, error) {
	rows, err := r.q.IssueRanks(ctx, []uuid.UUID{issue})
	if err != nil {
		return "", err
	}
	if len(rows) == 0 {
		return "", apperr.ErrNotFound
	}
	return rows[0].Rank, nil
}

func (r repository) RankBefore(ctx context.Context, rank string, exclude []uuid.UUID) (string, error) {
	return r.q.RankBefore(ctx, store.RankBeforeParams{Rank: rank, Exclude: exclude})
}

func (r repository) RankAfter(ctx context.Context, rank string, exclude []uuid.UUID) (string, error) {
	return r.q.RankAfter(ctx, store.RankAfterParams{Rank: rank, Exclude: exclude})
}

func (r repository) SetRank(ctx context.Context, issue uuid.UUID, rank string) error {
	return r.q.SetRank(ctx, store.SetRankParams{ID: issue, Rank: rank})
}

func (r repository) Rebalance(ctx context.Context) error { return r.q.RebalanceRanks(ctx) }
