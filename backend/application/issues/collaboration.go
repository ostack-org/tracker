package issues

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// publish announces something that happened to an issue.
func publish(ctx context.Context, repo domain.Repository, a spaces.Access, r domain.Record, event string, payload map[string]any) error {
	payload["key"] = r.Key
	return repo.Publish(ctx, domain.Event{SpaceID: a.ID, IssueID: r.ID, Type: event, Payload: payload})
}

func (s *Service) LinkTypes(ctx context.Context, m identity.Member) ([]domain.LinkType, error) {
	out := []domain.LinkType{}
	err := s.tx(ctx, m, func(repo domain.Repository, _ spaces.Finder) error {
		types, err := repo.LinkTypes(ctx)
		out = append(out, types...)
		return err
	})
	return out, err
}

func (s *Service) Links(ctx context.Context, m identity.Member, key string) (domain.Links, error) {
	out := domain.Links{Links: []domain.Link{}, Remote: []domain.RemoteLink{}}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) (err error) {
		out, err = repo.Links(ctx, r.ID)
		return err
	})
	return out, err
}

// Link joins two issues. An inward phrase ("is blocked by") points the link
// at this issue.
func (s *Service) Link(ctx context.Context, m identity.Member, key string, in domain.LinkInput) (domain.Links, error) {
	var out domain.Links
	err := s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, sp spaces.Finder, r domain.Record, a spaces.Access) error {
		other, _, err := domain.Open(ctx, repo, sp, m, in.Issue, spaces.View, false)
		if errors.Is(err, apperr.ErrNotFound) || errors.Is(err, apperr.ErrForbidden) {
			return apperr.InvalidError("issue " + strconv.Quote(in.Issue) + " not found")
		}
		if err != nil {
			return err
		}
		if other.ID == r.ID {
			return apperr.InvalidError("an issue cannot link to itself")
		}
		t, err := repo.ResolveLinkType(ctx, strings.TrimSpace(in.Type))
		if errors.Is(err, apperr.ErrNotFound) {
			return domain.UnknownRef("link type", in.Type)
		}
		if err != nil {
			return err
		}
		src, dst := r.ID, other.ID
		if t.Inverted(in.Type) {
			src, dst = dst, src
		}
		if err := repo.CreateLink(ctx, src, dst, t.ID); err != nil {
			return err
		}
		if err := publish(ctx, repo, a, r, "issue.linked", map[string]any{"type": t.Name, "issue": other.Key}); err != nil {
			return err
		}
		out, err = repo.Links(ctx, r.ID)
		return err
	})
	return out, err
}

func (s *Service) Unlink(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		source, destination, err := repo.LinkEnds(ctx, id)
		if err != nil {
			return err
		}
		if source != r.ID && destination != r.ID {
			return apperr.ErrNotFound
		}
		if err := repo.DeleteLink(ctx, id); err != nil {
			return err
		}
		return publish(ctx, repo, a, r, "issue.unlinked", map[string]any{"link": id})
	})
}

func (s *Service) AddRemoteLink(ctx context.Context, m identity.Member, key string, in domain.RemoteLinkInput) (domain.Links, error) {
	in, err := in.Prepare()
	if err != nil {
		return domain.Links{}, err
	}
	var out domain.Links
	err = s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		if err := repo.CreateRemoteLink(ctx, r.ID, in); err != nil {
			return err
		}
		if err := publish(ctx, repo, a, r, "issue.remote_linked", map[string]any{"url": in.URL}); err != nil {
			return err
		}
		out, err = repo.Links(ctx, r.ID)
		return err
	})
	return out, err
}

func (s *Service) DeleteRemoteLink(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		return found(repo.DeleteRemoteLink(ctx, r.ID, id))
	})
}

// Comments lists the comments the caller may see, oldest first.
func (s *Service) Comments(ctx context.Context, m identity.Member, key string, limit, offset int32) ([]domain.Comment, error) {
	out := []domain.Comment{}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		comments, err := repo.Comments(ctx, r.ID, limit, offset)
		out = append(out, comments...)
		return err
	})
	return out, err
}

// AddComment needs only View access: viewers may comment, as in Jira. The
// author starts watching the issue.
func (s *Service) AddComment(ctx context.Context, m identity.Member, key string, in domain.CommentInput) (domain.Comment, error) {
	body, err := domain.CleanBody(in.Body)
	if err != nil {
		return domain.Comment{}, err
	}
	var out domain.Comment
	err = s.onIssue(ctx, m, key, spaces.View, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		c := domain.NewComment{IssueID: r.ID, ParentID: in.ParentID, Body: body}
		if in.ParentID != nil {
			parent, err := repo.Comment(ctx, *in.ParentID)
			if err != nil || parent.IssueID != r.ID {
				return apperr.InvalidError("parent comment not found on this issue")
			}
		}
		if in.Visibility != nil {
			if err := restrict(ctx, repo, a, *in.Visibility, &c); err != nil {
				return err
			}
		}
		id, err := repo.CreateComment(ctx, c)
		if err != nil {
			return err
		}
		if err := repo.Watch(ctx, r.ID, m.UserID, true); err != nil {
			return err
		}
		if err := publish(ctx, repo, a, r, "comment.created", map[string]any{"comment": id}); err != nil {
			return err
		}
		out = domain.Comment{ID: id, ParentID: in.ParentID, Author: &spaces.Person{ID: m.UserID}, Body: body, Visibility: in.Visibility,
			CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC()}
		return nil
	})
	return out, err
}

// restrict limits a new comment to a role or group the author is part of.
func restrict(ctx context.Context, repo domain.Repository, a spaces.Access, v domain.Visibility, c *domain.NewComment) error {
	switch v.Type {
	case "role":
		id, err := repo.Role(ctx, a.ID, v.Value)
		if err != nil {
			return domain.UnknownRef("role", v.Value)
		}
		c.VisibleToRoleID = &id
	case "group":
		id, err := repo.Group(ctx, v.Value)
		if err != nil {
			return domain.UnknownRef("group", v.Value)
		}
		c.VisibleToGroupID = &id
	default:
		return apperr.InvalidError(`visibility type must be "role" or "group"`)
	}
	ok, err := repo.CanRestrict(ctx, c.IssueID, c.VisibleToRoleID, c.VisibleToGroupID)
	if err == nil && !ok {
		return apperr.InvalidError("you can only restrict a comment to a role you hold or a group you belong to")
	}
	return err
}

// onComment runs fn on a comment the caller may change: their own, or any as a
// space administrator.
func (s *Service) onComment(ctx context.Context, m identity.Member, key string, id uuid.UUID,
	fn func(domain.Repository, domain.Record, spaces.Access) error) error {
	return s.onIssue(ctx, m, key, spaces.View, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		c, err := repo.Comment(ctx, id)
		if err != nil {
			return err
		}
		if c.IssueID != r.ID {
			return apperr.ErrNotFound
		}
		if !c.ChangeableBy(m.UserID, a.Level) {
			return apperr.ErrForbidden
		}
		return fn(repo, r, a)
	})
}

func (s *Service) UpdateComment(ctx context.Context, m identity.Member, key string, id uuid.UUID, body string) error {
	body, err := domain.CleanBody(body)
	if err != nil {
		return err
	}
	return s.onComment(ctx, m, key, id, func(repo domain.Repository, r domain.Record, a spaces.Access) error {
		if err := repo.UpdateComment(ctx, id, body); err != nil {
			return err
		}
		return publish(ctx, repo, a, r, "comment.updated", map[string]any{"comment": id})
	})
}

func (s *Service) DeleteComment(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.onComment(ctx, m, key, id, func(repo domain.Repository, r domain.Record, a spaces.Access) error {
		if err := repo.DeleteComment(ctx, id); err != nil {
			return err
		}
		return publish(ctx, repo, a, r, "comment.deleted", map[string]any{"comment": id})
	})
}

// Vote adds or removes the caller's vote. As in Jira, reporters cannot vote
// for their own issues, nor can anyone vote on resolved ones.
func (s *Service) Vote(ctx context.Context, m identity.Member, key string, on bool) (domain.Social, error) {
	var out domain.Social
	err := s.onIssue(ctx, m, key, spaces.View, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		if on {
			if r.ReporterID != nil && *r.ReporterID == m.UserID {
				return apperr.InvalidError("you cannot vote for an issue you reported")
			}
			if r.ResolutionID != nil {
				return apperr.InvalidError("you cannot vote on a resolved issue")
			}
		}
		if err := repo.Vote(ctx, r.ID, on); err != nil {
			return err
		}
		var err error
		out, err = repo.Social(ctx, r.ID)
		return err
	})
	return out, err
}

// Watch starts or stops a user watching. Others may be added or removed only
// by space administrators, and must be able to see the space.
func (s *Service) Watch(ctx context.Context, m identity.Member, key string, user *uuid.UUID, on bool) (domain.Social, error) {
	var out domain.Social
	err := s.onIssue(ctx, m, key, spaces.View, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		who := m.UserID
		if user != nil && *user != m.UserID {
			if a.Level < spaces.Admin {
				return apperr.ErrForbidden
			}
			if on {
				if err := checkCanSee(ctx, repo, a.ID, user); err != nil {
					return err
				}
			}
			who = *user
		}
		if err := repo.Watch(ctx, r.ID, who, on); err != nil {
			return err
		}
		var err error
		out, err = repo.Social(ctx, r.ID)
		return err
	})
	return out, err
}

func (s *Service) Watchers(ctx context.Context, m identity.Member, key string) ([]spaces.Person, error) {
	out := []spaces.Person{}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		people, err := repo.Watchers(ctx, r.ID)
		out = append(out, people...)
		return err
	})
	return out, err
}
