package issues

import (
	"math"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"app/shared/apperr"
)

// Transition is a move an issue can make from its current status, with the
// rules that guard it.
type Transition struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	ToStatus Status    `json:"to_status"`
	// CommentRequired tells clients to ask for a comment before moving.
	CommentRequired bool  `json:"comment_required,omitempty"`
	Rules           Rules `json:"-"`
}

// PickTransition finds the transition named by id, name or target status name
// among those available from a status.
func PickTransition(available []Transition, ref, from string) (Transition, error) {
	i := slices.IndexFunc(available, func(t Transition) bool {
		return t.ID.String() == ref || strings.EqualFold(t.Name, ref) || strings.EqualFold(t.ToStatus.Name, ref)
	})
	if i >= 0 {
		return available[i], nil
	}
	names := make([]string, len(available))
	for j, t := range available {
		names[j] = strconv.Quote(t.Name)
	}
	return Transition{}, apperr.InvalidError("no such transition from " + strconv.Quote(from) + "; available: " + strings.Join(names, ", "))
}

// Workflow is a process: the statuses issues using it can be in, the status
// they start in, and the transitions between statuses.
type Workflow struct {
	ID            uuid.UUID            `json:"id"`
	Name          string               `json:"name"`
	Space         *string              `json:"space"` // key of the space that owns it; nil for organization-wide
	Default       bool                 `json:"default"`
	Version       int32                `json:"version"`
	Statuses      []WorkflowStatus     `json:"statuses"`
	InitialStatus uuid.UUID            `json:"initial_status"`
	Transitions   []WorkflowTransition `json:"transitions"`
}

type WorkflowStatus struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
	Space    *string   `json:"space"` // key of the space the status belongs to; nil for organization-wide
	// Position is where the status sits on the workflow's diagram; nil until
	// someone places it.
	Position *Position `json:"position,omitempty"`
}

// Position places a status on a workflow's diagram. It is presentation only:
// it never changes how work moves.
type Position struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

const maxCoordinate = 1e6

func (p Position) valid() bool {
	return !math.IsNaN(p.X) && !math.IsNaN(p.Y) && math.Abs(p.X) <= maxCoordinate && math.Abs(p.Y) <= maxCoordinate
}

// WorkflowTransition is a transition as defined. Without From it is open from
// every status.
type WorkflowTransition struct {
	ID   *uuid.UUID  `json:"id"` // nil for a new transition
	Name string      `json:"name"`
	From []uuid.UUID `json:"from"`
	To   uuid.UUID   `json:"to"`
	Rules
}

// WorkflowInput creates a workflow or replaces one's definition.
type WorkflowInput struct {
	Space         string               `json:"space"` // owning space key; empty for organization-wide
	Version       *int32               `json:"version"`
	Name          *string              `json:"name"`
	Statuses      []uuid.UUID          `json:"statuses"`
	InitialStatus uuid.UUID            `json:"initial_status"`
	Transitions   []WorkflowTransition `json:"transitions"`
	// Layout places statuses on the diagram. A status left out keeps where
	// it was.
	Layout map[uuid.UUID]Position `json:"layout"`
}

// WorkflowDraft is a checked workflow definition, ready to store.
type WorkflowDraft struct {
	Name          string
	Statuses      []uuid.UUID
	InitialStatus uuid.UUID
	Transitions   []WorkflowTransition
	Layout        map[uuid.UUID]Position
}

const maxTransitions = 100

// Check validates a definition: every transition joins statuses of the
// workflow, names are unique among the moves out of a status, and every
// status can be reached from the initial one.
func (in WorkflowInput) Check() (WorkflowDraft, error) {
	name, err := CleanName(in.Name, true)
	if err != nil {
		return WorkflowDraft{}, err
	}
	d := WorkflowDraft{Name: *name, InitialStatus: in.InitialStatus}
	for _, s := range in.Statuses {
		if !slices.Contains(d.Statuses, s) {
			d.Statuses = append(d.Statuses, s)
		}
	}
	if len(d.Statuses) == 0 {
		return d, apperr.InvalidError("a workflow needs at least one status")
	}
	if !slices.Contains(d.Statuses, d.InitialStatus) {
		return d, apperr.InvalidError("initial_status must be one of the workflow's statuses")
	}
	d.Layout = map[uuid.UUID]Position{}
	for s, p := range in.Layout {
		if !slices.Contains(d.Statuses, s) {
			continue
		}
		if !p.valid() {
			return d, apperr.InvalidError("layout has a position off the diagram")
		}
		d.Layout[s] = p
	}
	if len(in.Transitions) > maxTransitions {
		return d, apperr.InvalidError("a workflow has at most " + strconv.Itoa(maxTransitions) + " transitions")
	}
	for _, t := range in.Transitions {
		n, err := CleanName(&t.Name, true)
		if err != nil {
			return d, apperr.InvalidError("transition " + err.Error())
		}
		t.Name = *n
		label := "transition " + strconv.Quote(t.Name)
		if !slices.Contains(d.Statuses, t.To) {
			return d, apperr.InvalidError(label + " goes to a status outside the workflow")
		}
		from := []uuid.UUID{}
		for _, f := range t.From {
			if !slices.Contains(d.Statuses, f) {
				return d, apperr.InvalidError(label + " starts from a status outside the workflow")
			}
			if f != t.To && !slices.Contains(from, f) {
				from = append(from, f)
			}
		}
		if len(t.From) > 0 && len(from) == 0 {
			return d, apperr.InvalidError(label + " only leads back to where it starts")
		}
		t.From = from
		if t.Rules, err = t.Rules.Check(); err != nil {
			return d, apperr.InvalidError(label + ": " + err.Error())
		}
		d.Transitions = append(d.Transitions, t)
	}
	for _, s := range d.Statuses {
		seen := map[string]bool{}
		for _, t := range d.Transitions {
			if !t.leaves(s) {
				continue
			}
			k := strings.ToLower(t.Name)
			if seen[k] {
				return d, apperr.InvalidError("two transitions out of the same status are named " + strconv.Quote(t.Name))
			}
			seen[k] = true
		}
	}
	if lost := d.unreachable(); len(lost) > 0 {
		return d, apperr.InvalidError("some statuses can't be reached from the initial status; add a transition into each")
	}
	return d, nil
}

// leaves reports whether the transition can be taken from status s.
func (t WorkflowTransition) leaves(s uuid.UUID) bool {
	return t.To != s && (len(t.From) == 0 || slices.Contains(t.From, s))
}

// unreachable lists the statuses no path of transitions leads to.
func (d WorkflowDraft) unreachable() []uuid.UUID {
	reached := map[uuid.UUID]bool{d.InitialStatus: true}
	for grew := true; grew; {
		grew = false
		for _, t := range d.Transitions {
			if reached[t.To] {
				continue
			}
			for s := range reached {
				if t.leaves(s) {
					reached[t.To], grew = true, true
					break
				}
			}
		}
	}
	var out []uuid.UUID
	for _, s := range d.Statuses {
		if !reached[s] {
			out = append(out, s)
		}
	}
	return out
}

// Stranded is a status issues are in that a workflow change would leave out.
type Stranded struct {
	Status string
	Count  int64
}

// StrandedError explains why a workflow change would leave issues behind.
func StrandedError(what string, stranded []Stranded) error {
	parts := make([]string, len(stranded))
	for i, s := range stranded {
		parts[i] = strconv.FormatInt(s.Count, 10) + " in " + strconv.Quote(s.Status)
	}
	return apperr.ConflictError(what + " would leave work items in statuses it lacks (" +
		strings.Join(parts, ", ") + "); move them first")
}

// WorkflowScheme is the workflow a space uses for each work type. Types not
// listed use Default, and without a default the organization's default
// workflow applies.
type WorkflowScheme struct {
	Default *uuid.UUID     `json:"default"`
	Types   []TypeWorkflow `json:"types"`
}

type TypeWorkflow struct {
	Type     uuid.UUID `json:"type"`
	Workflow uuid.UUID `json:"workflow"`
}

// Check drops duplicates; a type listed twice is an error.
func (s WorkflowScheme) Check() (WorkflowScheme, error) {
	out := WorkflowScheme{Default: s.Default, Types: []TypeWorkflow{}}
	for _, t := range s.Types {
		if slices.ContainsFunc(out.Types, func(o TypeWorkflow) bool { return o.Type == t.Type }) {
			return out, apperr.InvalidError("a work type is listed twice")
		}
		out.Types = append(out.Types, t)
	}
	return out, nil
}

// Workflow is the workflow the scheme picks for a type, or nil for the
// organization's default.
func (s WorkflowScheme) Workflow(issueType uuid.UUID) *uuid.UUID {
	for _, t := range s.Types {
		if t.Type == issueType {
			return &t.Workflow
		}
	}
	return s.Default
}
