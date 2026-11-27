package issues

import (
	"context"
	"errors"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

func transitions(ctx context.Context, repo domain.Repository, r domain.Record, space uuid.UUID) ([]domain.Transition, error) {
	wf, err := repo.Workflow(ctx, space, r.TypeID)
	if err != nil {
		return nil, err
	}
	return repo.Transitions(ctx, wf, r.StatusID, space)
}

// Transitions lists the moves available from the issue's current status.
func (s *Service) Transitions(ctx context.Context, m identity.Member, key string) ([]domain.Transition, error) {
	var out []domain.Transition
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) (err error) {
		if a.Level < spaces.Edit {
			out = []domain.Transition{}
			return nil
		}
		out, err = transitions(ctx, repo, r, a.ID)
		return err
	})
	return out, err
}

// Transition moves an issue along its workflow. Entering a done status sets a
// resolution; leaving one clears it.
func (s *Service) Transition(ctx context.Context, m identity.Member, key string, in domain.TransitionRequest) (domain.Issue, error) {
	var out domain.Issue
	err := s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		if in.Version != nil && *in.Version != r.Version {
			return domain.ErrStale
		}
		available, err := transitions(ctx, repo, r, a.ID)
		if err != nil {
			return err
		}
		t, err := domain.PickTransition(available, in.Transition, r.StatusName)
		if err != nil {
			return err
		}
		var resolution *uuid.UUID
		resName := ""
		if t.ToStatus.Category == "done" {
			ref := "Done"
			if in.Resolution != nil {
				ref = *in.Resolution
			}
			id, err := repo.ResolveResolution(ctx, ref)
			if errors.Is(err, apperr.ErrNotFound) {
				return domain.UnknownRef("resolution", ref)
			}
			if err != nil {
				return err
			}
			resolution, resName = &id, ref
		} else if in.Resolution != nil {
			return apperr.InvalidError("only done statuses take a resolution")
		}
		saved, err := repo.Transition(ctx, r.ID, t.ToStatus.ID, resolution, r.Version)
		if err != nil {
			return err
		}
		if !saved {
			return domain.ErrStale
		}
		changes := domain.ChangeList{{Field: "status", FromID: r.StatusID.String(), From: r.StatusName, ToID: t.ToStatus.ID.String(), To: t.ToStatus.Name}}
		if from, to := domain.IDString(r.ResolutionID), domain.IDString(resolution); from != to {
			changes = append(changes, domain.Change{Field: "resolution", FromID: from, From: deref(r.ResolutionName), ToID: to, To: resName})
		}
		if err := record(ctx, repo, a.ID, r.ID, r.Key, "issue.transitioned", changes); err != nil {
			return err
		}
		out, err = view(ctx, repo, r.ID, a.Level)
		return err
	})
	return out, err
}

// Delete hides an issue and its sub-tasks. Space administrators only, as in
// Jira's default permissions. Keys are never reused.
func (s *Service) Delete(ctx context.Context, m identity.Member, key string) error {
	return s.onIssue(ctx, m, key, spaces.Admin, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		if err := repo.Delete(ctx, r.ID); err != nil {
			return err
		}
		return repo.Publish(ctx, domain.Event{SpaceID: a.ID, IssueID: r.ID, Type: "issue.deleted", Payload: map[string]any{"key": r.Key}})
	})
}
