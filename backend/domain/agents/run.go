// Package agents holds the runs of coding agents working on issues for a
// person, such as Claude Code connected over MCP, and the rules of their status.
package agents

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	issues "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// State is what a run is doing, as its agent reports it.
type State string

const (
	Working State = "working"
	Waiting State = "waiting" // for the person: an answer, a review, an approval
	Blocked State = "blocked" // on something outside: a failing service, a missing access
	Done    State = "done"
	Failed  State = "failed"
	Stopped State = "stopped"
	// Idle is never reported: a working run shows it after IdleAfter without a
	// sign of life.
	Idle State = "idle"
)

// IdleAfter is how long a working agent may stay silent before it shows idle.
const IdleAfter = 5 * time.Minute

// ShownFor is how long a finished run stays on its issue.
const ShownFor = time.Hour

// NoteLimit is the longest note, in characters.
const NoteLimit = 280

var labels = map[State]string{
	Working: "Working", Waiting: "Waiting", Blocked: "Blocked", Done: "Done",
	Failed: "Failed", Stopped: "Stopped", Idle: "Idle",
}

// ParseState accepts a state an agent may report.
func ParseState(s string) (State, error) {
	st := State(strings.ToLower(strings.TrimSpace(s)))
	if _, ok := labels[st]; !ok || st == Idle {
		return "", apperr.InvalidError("status must be working, waiting, blocked, done, failed or stopped")
	}
	return st, nil
}

// Active reports whether the state still has the agent on the issue.
func (s State) Active() bool { return s == Working || s == Waiting || s == Blocked }

func (s State) Label() string { return labels[s] }

// Run is one agent's stretch of work on an issue.
type Run struct {
	ID         uuid.UUID      `json:"id"`
	Runtime    string         `json:"agent"` // claude_code, codex, ... or agent
	Person     *spaces.Person `json:"person"`
	State      State          `json:"status"`
	Note       string         `json:"note,omitempty"`
	StartedAt  time.Time      `json:"started_at"`
	SeenAt     time.Time      `json:"seen_at"`
	FinishedAt *time.Time     `json:"finished_at,omitempty"`
	Mine       bool           `json:"mine"`
	Key        string         `json:"key,omitempty"` // the issue's, in lists of runs

	Issue    uuid.UUID `json:"-"`
	PersonID uuid.UUID `json:"-"`
}

// Shown is the run as the issue shows it at now: working turns idle after a
// silence, and a finished run is gone after ShownFor.
func (r Run) Shown(now time.Time) (Run, bool) {
	if r.FinishedAt != nil && now.Sub(*r.FinishedAt) > ShownFor {
		return Run{}, false
	}
	if r.State == Working && now.Sub(r.SeenAt) > IdleAfter {
		r.State = Idle
	}
	return r, true
}

// Report is a status an agent sends for an issue.
type Report struct {
	State State
	Note  string
}

// NewReport checks a status and note.
func NewReport(state, note string) (Report, error) {
	st, err := ParseState(state)
	if err != nil {
		return Report{}, err
	}
	note = strings.TrimSpace(note)
	if utf8.RuneCountInString(note) > NoteLimit {
		return Report{}, apperr.InvalidError("note is longer than 280 characters")
	}
	return Report{State: st, Note: note}, nil
}

// Apply decides what a report means for the issue's active run, if any, made
// by the person (by). It returns the run to store, whether it is new, and the
// history change worth recording, if any.
func Apply(active *Run, by uuid.UUID, runtime string, rep Report, now time.Time) (Run, bool, *issues.Change, error) {
	if active != nil && active.PersonID != by {
		return Run{}, false, nil, apperr.ConflictError("another person's agent is working on this issue")
	}
	if active == nil && !rep.State.Active() {
		return Run{}, false, nil, apperr.ConflictError("no agent is working on this issue")
	}
	run, fresh := Run{Runtime: runtime, PersonID: by, StartedAt: now}, true
	from := ""
	if active != nil {
		run, fresh, from = *active, false, describe(active.State, active.Note)
	}
	run.State, run.Note, run.SeenAt = rep.State, rep.Note, now
	if !rep.State.Active() {
		run.FinishedAt = &now
	}
	var change *issues.Change
	if to := describe(rep.State, rep.Note); to != from {
		change = &issues.Change{Field: HistoryField, From: from, To: to}
	}
	return run, fresh, change, nil
}

// HistoryField names agent status changes in an issue's history.
const HistoryField = "agent"

func describe(s State, note string) string {
	if note == "" {
		return s.Label()
	}
	return s.Label() + ": " + note
}

// Repository stores runs. Runs of a person may be changed only by them.
type Repository interface {
	// Latest is the issue's most recent run, or apperr.ErrNotFound.
	Latest(ctx context.Context, issue uuid.UUID) (Run, error)
	// Shown is each issue's latest run that may still show: active, or
	// finished within ShownFor. Issues the caller cannot see are left out.
	Shown(ctx context.Context) ([]Run, error)
	// Active is the issue's working, waiting or blocked run, or apperr.ErrNotFound.
	Active(ctx context.Context, issue uuid.UUID) (Run, error)
	Create(ctx context.Context, issue uuid.UUID, r Run) (uuid.UUID, error)
	// Save stores the run's state, note and times.
	Save(ctx context.Context, r Run) error
	// Touch marks the caller's active runs of the runtime as alive, and reports
	// how many it touched.
	Touch(ctx context.Context, runtime string) (int64, error)
}

// Finder finds a visible run's issue, for contexts that cite runs.
type Finder interface {
	// RunIssue is the issue of a visible run, or apperr.ErrNotFound.
	RunIssue(ctx context.Context, id uuid.UUID) (uuid.UUID, error)
}

// Issues is what runs need of the issues context: finding an issue and
// writing to its history.
type Issues interface {
	issues.Finder
	RecordChanges(ctx context.Context, issue uuid.UUID, changes []issues.Change) error
}
