package issues

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Create adds an issue to a space. With an idempotency key, a repeat of the
// same request returns the first issue and replayed is true.
func (s *Service) Create(ctx context.Context, m identity.Member, spaceKey, idemKey string, in domain.NewIssue) (out domain.Issue, replayed bool, err error) {
	in.Title = strings.TrimSpace(in.Title)
	if err := domain.CheckTitle(in.Title); err != nil {
		return out, false, err
	}
	labels, err := domain.CleanLabels(in.Labels)
	if err != nil {
		return out, false, err
	}
	start, err := domain.ParseDate(in.StartDate, "start_date")
	if err != nil {
		return out, false, err
	}
	due, err := domain.ParseDate(in.DueDate, "due_date")
	if err != nil {
		return out, false, err
	}
	if in.ReporterID == nil {
		in.ReporterID = &m.UserID
	}
	err = s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		if idemKey != "" {
			prior, err := claim(ctx, repo, idemKey, spaceKey, in)
			if err != nil {
				return err
			}
			if prior != nil {
				r, err := repo.Record(ctx, *prior)
				if err != nil {
					return err
				}
				a, err := spaces.Check(ctx, sp, m, r.SpaceKey, spaces.View, false)
				if err != nil {
					return err
				}
				replayed = true
				out, err = view(ctx, repo, r.ID, a.Level)
				return err
			}
		}

		a, err := spaces.Check(ctx, sp, m, spaceKey, spaces.Edit, true)
		if err != nil {
			return err
		}
		ref := in.Type
		if ref == "" {
			ref = domain.DefaultType
		}
		typ, err := resolveType(ctx, repo, a.ID, ref)
		if err != nil {
			return err
		}
		var parentID *uuid.UUID
		if in.Parent != nil {
			p, err := findParent(ctx, repo, *in.Parent, typ.HierarchyLevel, a.ID)
			if err != nil {
				return err
			}
			parentID = &p.ID
		} else if typ.HierarchyLevel < 0 {
			return apperr.InvalidError("a sub-task needs a parent")
		}
		var priority *uuid.UUID
		if in.Priority != nil {
			id, err := resolvePriority(ctx, repo, a.ID, *in.Priority)
			if err != nil {
				return err
			}
			priority = &id
		} else if id, err := repo.ResolvePriority(ctx, a.ID, domain.DefaultPriority); err == nil {
			priority = &id
		} else if !errors.Is(err, apperr.ErrNotFound) {
			return err
		}
		for _, u := range []*uuid.UUID{in.AssigneeID, in.ReporterID} {
			if err := checkCanSee(ctx, repo, a.ID, u); err != nil {
				return err
			}
		}
		wf, err := repo.Workflow(ctx, a.ID, typ.ID)
		if err != nil {
			return err
		}
		status, err := repo.InitialStatus(ctx, wf)
		if errors.Is(err, apperr.ErrNotFound) {
			return apperr.ConflictError("the space's workflow has no initial status")
		}
		if err != nil {
			return err
		}
		spaceCode, number, err := repo.AllocateNumber(ctx, a.ID)
		if err != nil {
			return err
		}
		id, err := repo.Create(ctx, domain.Draft{SpaceID: a.ID, Number: number, Title: in.Title,
			Description: domain.Blank(deref(in.Description)), ParentID: parentID, TypeID: typ.ID, StatusID: status,
			PriorityID: priority, ReporterID: in.ReporterID, AssigneeID: in.AssigneeID, StartDate: start, DueDate: due})
		if err != nil {
			return err
		}
		if err := repo.SetLabels(ctx, id, labels); err != nil {
			return err
		}
		if err := initProject(ctx, repo, id, parentID, in.Project, in.Milestone); err != nil {
			return err
		}
		if _, err := setFields(ctx, repo, id, a.ID, in.Fields); err != nil {
			return err
		}
		// The reporter and creator watch new issues, as in Jira.
		for _, u := range []uuid.UUID{*in.ReporterID, m.UserID} {
			if err := repo.Watch(ctx, id, u, true); err != nil {
				return err
			}
		}
		if err := repo.Publish(ctx, domain.Event{SpaceID: a.ID, IssueID: id, Type: "issue.created",
			Payload: map[string]any{"key": domain.Key(spaceCode, number)}}); err != nil {
			return err
		}
		if idemKey != "" {
			if err := repo.SetIdempotencyResource(ctx, idemKey, id); err != nil {
				return err
			}
		}
		out, err = view(ctx, repo, id, a.Level)
		return err
	})
	return out, replayed, err
}

// claim reserves an idempotency key. It returns the issue an earlier identical
// request created, or nil when this request is the first.
func claim(ctx context.Context, repo domain.Repository, key, spaceKey string, in domain.NewIssue) (*uuid.UUID, error) {
	body, _ := json.Marshal(in)
	sum := sha256.Sum256(append([]byte("POST "+strings.ToUpper(spaceKey)+"\n"), body...))
	hash := hex.EncodeToString(sum[:])
	k, err := repo.ClaimIdempotencyKey(ctx, key, hash)
	if err != nil || k.Fresh {
		return nil, err
	}
	if k.RequestHash != hash || k.ResourceID == nil {
		return nil, domain.ErrKeyReused
	}
	return k.ResourceID, nil
}

func resolveType(ctx context.Context, repo domain.Repository, space uuid.UUID, ref string) (domain.Type, error) {
	t, err := repo.ResolveType(ctx, space, ref)
	if errors.Is(err, apperr.ErrNotFound) {
		return t, domain.UnknownRef("issue type", ref)
	}
	return t, err
}

func resolvePriority(ctx context.Context, repo domain.Repository, space uuid.UUID, ref string) (uuid.UUID, error) {
	id, err := repo.ResolvePriority(ctx, space, ref)
	if errors.Is(err, apperr.ErrNotFound) {
		return id, domain.UnknownRef("priority", ref)
	}
	return id, err
}

// findParent resolves the parent for an issue of a hierarchy level in a space.
func findParent(ctx context.Context, repo domain.Repository, key string, level int32, space uuid.UUID) (domain.Record, error) {
	p, err := domain.Find(ctx, repo, key)
	if errors.Is(err, apperr.ErrNotFound) {
		return p, apperr.InvalidError("parent issue not found")
	}
	if err != nil {
		return p, err
	}
	return p, domain.CheckParent(level, space, p)
}

func checkCanSee(ctx context.Context, repo domain.Repository, space uuid.UUID, user *uuid.UUID) error {
	if user == nil {
		return nil
	}
	ok, err := repo.CanSee(ctx, space, *user)
	if err == nil && !ok {
		return apperr.InvalidError("user " + user.String() + " cannot see this space")
	}
	return err
}
