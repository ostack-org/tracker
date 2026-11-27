package boards

import (
	"context"
	"time"

	"github.com/google/uuid"

	issues "app/domain/issues"
)

// Issues is what boards read about issues, which the issues context manages.
type Issues interface {
	issues.Finder
	Values(ctx context.Context, issues []uuid.UUID) ([]issues.StoredValue, error)
	LabelsOf(ctx context.Context, issues []uuid.UUID) (map[uuid.UUID][]string, error)
}

// Boards stores boards, their filters and columns. A method that finds one
// thing returns apperr.ErrNotFound when there is none.
type Boards interface {
	Spaces
	// List is every board, or those of one home space.
	List(ctx context.Context, space *uuid.UUID) ([]Summary, error)
	Board(ctx context.Context, id uuid.UUID) (Record, error)
	CreateFilter(ctx context.Context, name string, request *string, criteria StoredCriteria) (uuid.UUID, error)
	UpdateFilter(ctx context.Context, filter uuid.UUID, request *string, criteria StoredCriteria) error
	Create(ctx context.Context, space, filter uuid.UUID, name, boardType string) (uuid.UUID, error)
	Rename(ctx context.Context, id uuid.UUID, name string) error
	SaveSettings(ctx context.Context, id uuid.UUID, settings Settings) error
	Delete(ctx context.Context, id uuid.UUID) error
	// StoryPointsField is the organization's story points field.
	StoryPointsField(context.Context) (uuid.UUID, error)

	Columns(ctx context.Context, board uuid.UUID) ([]Column, error)
	// Statuses are the statuses that spaces can use.
	Statuses(ctx context.Context, spaces []uuid.UUID) ([]Status, error)
	AddColumn(ctx context.Context, board uuid.UUID, column NewColumn) error
	DeleteColumns(ctx context.Context, board uuid.UUID) error

	Cards(context.Context, CardQuery) ([]Card, error)
}

// Sprints stores sprints and what is in them.
type Sprints interface {
	Sprint(ctx context.Context, id uuid.UUID) (*Sprint, error)
	Sprints(ctx context.Context, board uuid.UUID, states []string) ([]*Sprint, error)
	SprintCounts(ctx context.Context, sprints []uuid.UUID) ([]SprintCount, error)
	CountSprints(ctx context.Context, board uuid.UUID) (int64, error)
	CreateSprint(context.Context, NewSprint) (uuid.UUID, error)
	UpdateSprint(ctx context.Context, id uuid.UUID, changes SprintInput) error
	StartSprint(ctx context.Context, id uuid.UUID, start, end time.Time) error
	// SettleSprint reports what is done and takes the rest out of the sprint.
	SettleSprint(ctx context.Context, id uuid.UUID) ([]Settled, error)
	CloseSprint(ctx context.Context, id uuid.UUID) error
	DeleteSprint(ctx context.Context, id uuid.UUID) error
	JoinSprint(ctx context.Context, sprint, issue uuid.UUID) error
	LeaveOpenSprints(ctx context.Context, issue uuid.UUID) error
}

// Ranks stores the order of issues.
type Ranks interface {
	Rank(ctx context.Context, issue uuid.UUID) (string, error)
	// RankBefore and RankAfter are the neighbouring ranks, ignoring issues
	// that are being moved.
	RankBefore(ctx context.Context, rank string, exclude []uuid.UUID) (string, error)
	RankAfter(ctx context.Context, rank string, exclude []uuid.UUID) (string, error)
	SetRank(ctx context.Context, issue uuid.UUID, rank string) error
	// Rebalance spreads every rank out again.
	Rebalance(context.Context) error
}

// Repository is everything boards store.
type Repository interface {
	Boards
	Sprints
	Ranks
}
