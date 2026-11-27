package issues

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Move gives an issue, and its sub-tasks, a new key in another space. The old
// keys keep resolving. Sub-tasks move only with their parent.
func (s *Service) Move(ctx context.Context, m identity.Member, key string, in domain.MoveRequest) (domain.Issue, error) {
	var out domain.Issue
	err := s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, sp spaces.Finder, r domain.Record, from spaces.Access) error {
		if in.Version != nil && *in.Version != r.Version {
			return domain.ErrStale
		}
		if r.HierarchyLevel < 0 {
			var number int64
			if r.ParentNumber != nil {
				number = *r.ParentNumber
			}
			return apperr.InvalidError("sub-tasks move with their parent; move " + domain.Key(deref(r.ParentSpaceKey), number))
		}
		to, err := spaces.Check(ctx, sp, m, in.Space, spaces.Edit, true)
		if err != nil {
			return err
		}
		if to.ID == from.ID {
			return apperr.InvalidError("the issue is already in " + to.Key)
		}
		kids, err := repo.SubtaskIDs(ctx, r.ID)
		if err != nil {
			return err
		}
		if err := moveOne(ctx, repo, r, from, to, in.Status, r.ParentID); err != nil {
			return err
		}
		for _, k := range kids {
			kid, err := repo.Record(ctx, k)
			if err != nil {
				return err
			}
			if err := moveOne(ctx, repo, kid, from, to, nil, &r.ID); err != nil {
				return err
			}
		}
		out, err = view(ctx, repo, r.ID, to.Level)
		return err
	})
	return out, err
}

// moveOne moves a single issue. It keeps its status when the target workflow
// has it, takes the requested one, or else starts over.
func moveOne(ctx context.Context, repo domain.Repository, r domain.Record, from, to spaces.Access, status *string, parent *uuid.UUID) error {
	if _, err := repo.ResolveType(ctx, to.ID, r.TypeID.String()); err != nil {
		if errors.Is(err, apperr.ErrNotFound) {
			return apperr.InvalidError(to.Key + " does not offer issue type " + strconv.Quote(r.TypeName))
		}
		return err
	}
	wf, err := repo.Workflow(ctx, to.ID, r.TypeID)
	if err != nil {
		return err
	}
	st, stName := r.StatusID, r.StatusName
	ok, err := repo.HasStatus(ctx, wf, st)
	if err != nil {
		return err
	}
	if status != nil {
		ts, err := repo.Transitions(ctx, wf, st, to.ID)
		if err != nil {
			return err
		}
		ok = false
		for _, t := range ts {
			if strings.EqualFold(t.ToStatus.Name, *status) || t.ToStatus.ID.String() == *status {
				st, stName, ok = t.ToStatus.ID, t.ToStatus.Name, true
				break
			}
		}
		if !ok {
			return apperr.InvalidError("status " + strconv.Quote(*status) + " is not in " + to.Key + "'s workflow")
		}
	}
	if !ok {
		if st, err = repo.InitialStatus(ctx, wf); err != nil {
			return apperr.InvalidError(r.Key + "'s status " + strconv.Quote(r.StatusName) + " is not in " + to.Key + "'s workflow; pass status")
		}
		stName = ""
	}
	spaceCode, number, err := repo.AllocateNumber(ctx, to.ID)
	if err != nil {
		return err
	}
	if err := repo.Move(ctx, r.ID, to.ID, number, st, parent); err != nil {
		return err
	}
	if err := repo.AddAlias(ctx, r.Key, r.ID); err != nil {
		return err
	}
	if stName == "" {
		moved, err := repo.Record(ctx, r.ID)
		if err != nil {
			return err
		}
		stName = moved.StatusName
	}
	newKey := domain.Key(spaceCode, number)
	changes := domain.ChangeList{
		{Field: "space", FromID: from.ID.String(), From: from.Key, ToID: to.ID.String(), To: to.Key},
		{Field: "key", From: r.Key, To: newKey},
	}
	if st != r.StatusID {
		changes = append(changes, domain.Change{Field: "status", FromID: r.StatusID.String(), From: r.StatusName, ToID: st.String(), To: stName})
	}
	return record(ctx, repo, to.ID, r.ID, newKey, "issue.moved", changes)
}
