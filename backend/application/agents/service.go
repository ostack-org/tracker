// Package agents holds the use cases of agent runs: an agent reports its
// status on an issue, shows signs of life, and the issue shows its run. Each
// runs in one tenant transaction.
package agents

import (
	"context"
	"errors"
	"time"

	domain "app/domain/agents"
	identity "app/domain/identity"
	issues "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Tx is what a use case works with inside one transaction.
type Tx interface {
	Runs() domain.Repository
	Issues() domain.Issues
	Spaces() spaces.Finder
}

// Store runs a function in a transaction scoped to the member's organization
// and user.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(Tx) error) error
}

type Service struct {
	store Store
	now   func() time.Time
}

func New(store Store) *Service { return &Service{store: store, now: time.Now} }

// Current is the run the issue shows, or nil when there is none.
func (s *Service) Current(ctx context.Context, m identity.Member, key string) (*domain.Run, error) {
	var out *domain.Run
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		rec, _, err := issues.Open(ctx, t.Issues(), t.Spaces(), m, key, spaces.View, false)
		if err != nil {
			return err
		}
		run, err := t.Runs().Latest(ctx, rec.ID)
		if errors.Is(err, apperr.ErrNotFound) {
			return nil
		} else if err != nil {
			return err
		}
		if shown, ok := run.Shown(s.now()); ok {
			shown.Mine = shown.PersonID == m.UserID
			out = &shown
		}
		return nil
	})
	return out, err
}

// Shown lists the runs that show on the issues the member can see, such as
// on a board's cards.
func (s *Service) Shown(ctx context.Context, m identity.Member) ([]domain.Run, error) {
	out := []domain.Run{}
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		runs, err := t.Runs().Shown(ctx)
		if err != nil {
			return err
		}
		now := s.now()
		for _, r := range runs {
			if shown, ok := r.Shown(now); ok {
				shown.Mine = shown.PersonID == m.UserID
				out = append(out, shown)
			}
		}
		return nil
	})
	return out, err
}

// Report sets the status of the member's agent on an issue: the first report
// starts a run, and done, failed or stopped ends it. Changes show in the
// issue's history.
func (s *Service) Report(ctx context.Context, m identity.Member, key, state, note string) (*domain.Run, error) {
	rep, err := domain.NewReport(state, note)
	if err != nil {
		return nil, err
	}
	runtime := m.Agent
	if runtime == "" {
		runtime = "agent"
	}
	err = s.store.InTenant(ctx, m, func(t Tx) error {
		rec, _, err := issues.Open(ctx, t.Issues(), t.Spaces(), m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		var active *domain.Run
		if a, err := t.Runs().Active(ctx, rec.ID); err == nil {
			active = &a
		} else if !errors.Is(err, apperr.ErrNotFound) {
			return err
		}
		run, fresh, change, err := domain.Apply(active, m.UserID, runtime, rep, s.now())
		if err != nil {
			return err
		}
		if fresh {
			_, err = t.Runs().Create(ctx, rec.ID, run)
		} else {
			err = t.Runs().Save(ctx, run)
		}
		if err != nil {
			return err
		}
		if change != nil {
			return t.Issues().RecordChanges(ctx, rec.ID, []issues.Change{*change})
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.Current(ctx, m, key)
}

// Heartbeat tells the member's active runs of their agent that it is still
// there, so they don't show idle.
func (s *Service) Heartbeat(ctx context.Context, m identity.Member) error {
	if m.Agent == "" {
		return nil
	}
	return s.store.InTenant(ctx, m, func(t Tx) error {
		_, err := t.Runs().Touch(ctx, m.Agent)
		return err
	})
}
