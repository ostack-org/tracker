package issues

import (
	"context"
	"errors"
	"slices"
	"strings"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
	"app/shared/uuid"
)

func transitions(ctx context.Context, repo domain.Repository, r domain.Record, space uuid.UUID) ([]domain.Transition, error) {
	wf, err := repo.Workflow(ctx, space, r.TypeID)
	if err != nil {
		return nil, err
	}
	return repo.Transitions(ctx, wf, r.StatusID, space)
}

// who are the facts conditions decide on: the actor and the issue.
func who(m identity.Member, r domain.Record, a spaces.Access) domain.Facts {
	return domain.Facts{Actor: m.UserID, Agent: m.Agent, SpaceAdmin: a.Level >= spaces.Admin, Issue: r}
}

// Transitions lists the moves the member may take from the issue's current
// status. Those whose conditions exclude them are left out.
func (s *Service) Transitions(ctx context.Context, m identity.Member, key string) ([]domain.Transition, error) {
	out := []domain.Transition{}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		if a.Level < spaces.Edit {
			return nil
		}
		all, err := transitions(ctx, repo, r, a.ID)
		f := who(m, r, a)
		for _, t := range all {
			if ok, _ := t.Rules.Allowed(f); ok {
				out = append(out, t)
			}
		}
		return err
	})
	return out, err
}

// facts adds what validators and actions need to the conditions' facts.
func facts(ctx context.Context, repo domain.Repository, f domain.Facts, rules domain.Rules, comment string) (domain.Facts, error) {
	var err error
	f.Comment = comment
	if f.Labels, err = repo.Labels(ctx, f.Issue.ID); err != nil {
		return f, err
	}
	if fields := rules.CustomFields(); len(fields) > 0 {
		values, err := repo.Values(ctx, []uuid.UUID{f.Issue.ID})
		if err != nil {
			return f, err
		}
		f.FilledFields = map[uuid.UUID]bool{}
		for _, v := range values {
			f.FilledFields[v.FieldID] = true
		}
		all, err := repo.Fields(ctx, &f.Issue.SpaceID)
		if err != nil {
			return f, err
		}
		f.FieldNames = map[uuid.UUID]string{}
		f.Inapplicable = map[uuid.UUID]bool{}
		for _, c := range all {
			f.FieldNames[c.ID] = c.Name
			f.Inapplicable[c.ID] = !c.AppliesTo(f.Issue.TypeID)
		}
	}
	if slices.ContainsFunc(rules.Validators, func(v domain.Rule) bool { return v.Type == "subtasks_done" }) {
		children, err := repo.Children(ctx, f.Issue.ID)
		if err != nil {
			return f, err
		}
		for _, c := range children {
			if c.StatusCategory != "done" {
				f.OpenSubtasks++
			}
		}
	}
	return f, nil
}

// effects applies what the transition's actions change and adds it to the
// history.
func effects(ctx context.Context, repo domain.Repository, f domain.Facts, e domain.Effects, changes *domain.ChangeList) error {
	r := f.Issue
	if e.Assign && domain.IDString(e.Assignee) != domain.IDString(r.AssigneeID) {
		if err := repo.Assign(ctx, r.ID, e.Assignee); err != nil {
			return err
		}
		to := domain.IDString(e.Assignee)
		changes.Add("assignee", domain.IDString(r.AssigneeID), deref(r.AssigneeName), to, to)
	}
	if len(e.AddLabels) > 0 {
		labels, err := domain.CleanLabels(append(slices.Clone(f.Labels), e.AddLabels...))
		if err != nil {
			return err
		}
		if !slices.Equal(labels, f.Labels) {
			if err := repo.SetLabels(ctx, r.ID, labels); err != nil {
				return err
			}
			changes.Add("labels", "", strings.Join(f.Labels, " "), "", strings.Join(labels, " "))
		}
	}
	return nil
}

// Transition moves an issue along its workflow. The transition's conditions
// decide whether the member may take it and its validators whether the issue
// is ready; its actions then change the issue. Entering a done status sets a
// resolution; leaving one clears it. A comment is added with the move.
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
		f := who(m, r, a)
		if ok, why := t.Rules.Allowed(f); !ok {
			return domain.ForbiddenTransition(t, why)
		}
		var comment string
		if in.Comment != nil && strings.TrimSpace(*in.Comment) != "" {
			if comment, err = domain.CleanBody(*in.Comment); err != nil {
				return err
			}
		}
		if f, err = facts(ctx, repo, f, t.Rules, comment); err != nil {
			return err
		}
		if err := t.Rules.Validate(f); err != nil {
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
		if err := effects(ctx, repo, f, t.Rules.Effects(f), &changes); err != nil {
			return err
		}
		if err := record(ctx, repo, a.ID, r.ID, r.Key, "issue.transitioned", changes); err != nil {
			return err
		}
		if comment != "" {
			if _, err := addComment(ctx, repo, m, a, r, domain.NewComment{IssueID: r.ID, Body: comment}); err != nil {
				return err
			}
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
