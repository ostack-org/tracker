// Package boards holds the use cases of boards, sprints, ranking and
// search. Each runs in one tenant transaction, except moving a card.
package boards

import (
	"context"

	"github.com/google/uuid"

	domain "app/domain/boards"
	identity "app/domain/identity"
	issues "app/domain/issues"
	spaces "app/domain/spaces"
)

// Tx is what a use case works with inside one transaction.
type Tx interface {
	Boards() domain.Repository
	Issues() domain.Issues
	Spaces() spaces.Finder
}

// Store runs a function in a transaction scoped to the member's organization
// and user.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(Tx) error) error
}

// IssueService is the part of the issues context a card move goes through, so
// that it follows the workflow like any other change.
type IssueService interface {
	Get(ctx context.Context, m identity.Member, key string) (issues.Issue, error)
	Transitions(ctx context.Context, m identity.Member, key string) ([]issues.Transition, error)
	Transition(ctx context.Context, m identity.Member, key string, in issues.TransitionRequest) (issues.Issue, error)
}

type Service struct {
	store  Store
	issues IssueService
}

func New(store Store, issues IssueService) *Service { return &Service{store: store, issues: issues} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(Tx) error) error {
	return s.store.InTenant(ctx, m, fn)
}

// openedBoard is a board with the caller's level in its home space.
type openedBoard struct {
	domain.Record
	access spaces.Access
}

// open loads a board and checks the caller's level in its home space.
func open(ctx context.Context, t Tx, m identity.Member, id uuid.UUID, need spaces.Level, write bool) (openedBoard, error) {
	r, err := t.Boards().Board(ctx, id)
	if err != nil {
		return openedBoard{}, err
	}
	a, err := spaces.Check(ctx, t.Spaces(), m, r.SpaceKey, need, write)
	if err != nil {
		return openedBoard{}, err
	}
	r.Criteria, err = r.Criteria.WithKeys(ctx, t.Boards())
	return openedBoard{r, a}, err
}

// onBoard runs fn on a board the member has at least the needed level on.
func (s *Service) onBoard(ctx context.Context, m identity.Member, id uuid.UUID, need spaces.Level, write bool,
	fn func(Tx, openedBoard) error) error {
	return s.tx(ctx, m, func(t Tx) error {
		b, err := open(ctx, t, m, id, need, write)
		if err != nil {
			return err
		}
		return fn(t, b)
	})
}

// openIssue finds an issue and checks the caller's level in its space.
func openIssue(ctx context.Context, t Tx, m identity.Member, key string, need spaces.Level, write bool) (issues.Record, error) {
	r, _, err := issues.Open(ctx, t.Issues(), t.Spaces(), m, key, need, write)
	return r, err
}
