package boards

import (
	"strings"
	"time"

	"github.com/google/uuid"

	"app/shared/apperr"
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

// OnBoard reports whether the sprint belongs to the board.
func (s Sprint) OnBoard(board uuid.UUID) bool { return s.BoardID != nil && *s.BoardID == board }

func (s Sprint) CheckEditable() error {
	if s.State == "closed" {
		return apperr.ConflictError("a completed sprint cannot change")
	}
	return nil
}

func (s Sprint) CheckTakesIssues() error {
	if s.State == "closed" {
		return apperr.ConflictError("a completed sprint cannot take issues")
	}
	return nil
}

func (s Sprint) CheckCompletable() error {
	if s.State != "active" {
		return apperr.ConflictError("only the active sprint can complete")
	}
	return nil
}

func (s Sprint) CheckDeletable() error {
	if s.State != "future" {
		return apperr.ConflictError("only a future sprint can be deleted")
	}
	return nil
}

// Window is when a future sprint runs if started now with the given changes:
// by default for two weeks from now.
func (s Sprint) Window(in SprintInput, now time.Time) (start, end time.Time, err error) {
	if s.State != "future" {
		return start, end, apperr.ConflictError("only a future sprint can start")
	}
	start = now
	if in.StartAt != nil {
		start = *in.StartAt
	} else if s.StartAt != nil {
		start = *s.StartAt
	}
	switch {
	case in.EndAt != nil:
		end = *in.EndAt
	case s.EndAt != nil && s.EndAt.After(start):
		end = *s.EndAt
	default:
		end = start.Add(defaultSprintLength)
	}
	if !end.After(start) {
		return start, end, apperr.InvalidError("end_at must be after start_at")
	}
	return start, end, nil
}

type SprintInput struct {
	Name    *string    `json:"name"`
	Goal    *string    `json:"goal"`
	StartAt *time.Time `json:"start_at"`
	EndAt   *time.Time `json:"end_at"`
}

// Prepare checks the input and trims its texts.
func (in SprintInput) Prepare() (SprintInput, error) {
	if in.Name != nil {
		n, err := CleanName(*in.Name)
		if err != nil {
			return in, err
		}
		in.Name = &n
	}
	if in.Goal != nil {
		g := strings.TrimSpace(*in.Goal)
		if len(g) > 2000 {
			return in, apperr.InvalidError("goal: at most 2000 characters")
		}
		in.Goal = &g
	}
	if in.StartAt != nil && in.EndAt != nil && !in.EndAt.After(*in.StartAt) {
		return in, apperr.InvalidError("end_at must be after start_at")
	}
	return in, nil
}

// NewSprint is a future sprint to be stored.
type NewSprint struct {
	BoardID uuid.UUID
	Name    string
	Goal    *string
	StartAt *time.Time
	EndAt   *time.Time
}

type Completion struct {
	MoveTo string `json:"move_to"` // "backlog" (default) or a future sprint's id
}

// ErrBadTarget refuses a sprint that cannot take unfinished issues.
var ErrBadTarget = apperr.InvalidError("move_to must be an open sprint on the same board")

// Target is the sprint unfinished issues go to, or nil for the backlog.
func (c Completion) Target() (*uuid.UUID, error) {
	if c.MoveTo == "" || c.MoveTo == "backlog" {
		return nil, nil
	}
	id, err := uuid.Parse(c.MoveTo)
	if err != nil {
		return nil, apperr.InvalidError(`move_to must be "backlog" or a sprint id`)
	}
	return &id, nil
}

type CompleteResult struct {
	Sprint     *Sprint `json:"sprint"`
	Completed  int     `json:"completed"`
	Incomplete int     `json:"incomplete"`
}

// Settled is what became of an issue when its sprint completed.
type Settled struct {
	IssueID uuid.UUID
	Done    bool
}

type SprintCount struct {
	SprintID    uuid.UUID
	Done, Total int64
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
