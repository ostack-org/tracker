package spaces

import (
	"context"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

func (s *Service) List(ctx context.Context, m identity.Member, archived bool) ([]spaces.Space, error) {
	out := []spaces.Space{}
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		records, err := repo.List(ctx, archived)
		for _, r := range records {
			out = append(out, r.View(m, r.LevelFor(m)))
		}
		return err
	})
	return out, err
}

// view reads a space as m sees it, requiring at least need.
func view(ctx context.Context, repo spaces.Repository, m identity.Member, key string, need spaces.Level) (spaces.Space, error) {
	r, l, err := spaces.Load(ctx, repo, m, key, need)
	return r.View(m, l), err
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string) (spaces.Space, error) {
	var out spaces.Space
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) (err error) {
		out, err = view(ctx, repo, m, key, spaces.None)
		return err
	})
	return out, err
}

// Create makes a space. The creator becomes its Administrator and, unless
// another is named, its lead.
func (s *Service) Create(ctx context.Context, m identity.Member, in spaces.NewSpace) (spaces.Space, error) {
	in, err := in.Prepare(m)
	if err != nil {
		return spaces.Space{}, err
	}
	var out spaces.Space
	err = s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		id, err := repo.Create(ctx, in)
		if err != nil {
			return err
		}
		role, err := repo.Role(ctx, id, "Administrator")
		if err != nil {
			return err
		}
		if _, err := repo.AddMember(ctx, id, role, &m.UserID, nil); err != nil {
			return err
		}
		out, err = view(ctx, repo, m, in.Key, spaces.Admin)
		return err
	})
	return out, err
}

// Update changes settings. Only space administrators and org admins may.
func (s *Service) Update(ctx context.Context, m identity.Member, key string, in spaces.Changes) (spaces.Space, error) {
	in, err := in.Prepare()
	if err != nil {
		return spaces.Space{}, err
	}
	var out spaces.Space
	err = s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.LoadWritable(ctx, repo, m, key, spaces.Admin)
		if err != nil {
			return err
		}
		if in.Key != nil && *in.Key != r.Key {
			if err := repo.AliasIssues(ctx, r.ID, r.Key); err != nil {
				return err
			}
			key = *in.Key
		} else {
			in.Key = nil
		}
		if err := repo.Update(ctx, r.ID, in); err != nil {
			return err
		}
		out, err = view(ctx, repo, m, key, spaces.None)
		return err
	})
	return out, err
}

// SetArchived archives or restores a space. Archived spaces are read-only and
// left out of the default listing.
func (s *Service) SetArchived(ctx context.Context, m identity.Member, key string, archived bool) error {
	return s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.Load(ctx, repo, m, key, spaces.Admin)
		if err != nil {
			return err
		}
		return repo.SetArchived(ctx, r.ID, archived)
	})
}

func (s *Service) Members(ctx context.Context, m identity.Member, key string) ([]spaces.Member, error) {
	out := []spaces.Member{}
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.Load(ctx, repo, m, key, spaces.View)
		if err != nil {
			return err
		}
		members, err := repo.Members(ctx, r.ID)
		out = append(out, members...)
		return err
	})
	return out, err
}

func (s *Service) AddMember(ctx context.Context, m identity.Member, key string, in spaces.NewMember) (uuid.UUID, error) {
	if err := in.Check(); err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.LoadWritable(ctx, repo, m, key, spaces.Admin)
		if err != nil {
			return err
		}
		role, err := repo.Role(ctx, r.ID, in.Role)
		if err != nil {
			return err
		}
		id, err = repo.AddMember(ctx, r.ID, role, in.UserID, in.GroupID)
		return err
	})
	return id, err
}

// SetMemberRole gives a member another of the fixed roles.
func (s *Service) SetMemberRole(ctx context.Context, m identity.Member, key string, id uuid.UUID, role string) error {
	if err := spaces.CheckRole(role); err != nil {
		return err
	}
	return s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.LoadWritable(ctx, repo, m, key, spaces.Admin)
		if err != nil {
			return err
		}
		roleID, err := repo.Role(ctx, r.ID, role)
		if err != nil {
			return err
		}
		found, err := repo.SetMemberRole(ctx, r.ID, id, roleID)
		return found404(found, err)
	})
}

func (s *Service) RemoveMember(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.LoadWritable(ctx, repo, m, key, spaces.Admin)
		if err != nil {
			return err
		}
		found, err := repo.RemoveMember(ctx, r.ID, id)
		return found404(found, err)
	})
}

// Join adds m to an open or limited space with the role spaces.JoinRole gives.
func (s *Service) Join(ctx context.Context, m identity.Member, key string) (spaces.Space, error) {
	var out spaces.Space
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, err := repo.Find(ctx, strings.ToUpper(key))
		if err != nil {
			return err
		}
		name, err := r.JoinRole(m)
		if err != nil {
			return err
		}
		role, err := repo.Role(ctx, r.ID, name)
		if err != nil {
			return err
		}
		if _, err := repo.AddMember(ctx, r.ID, role, &m.UserID, nil); err != nil {
			return err
		}
		out, err = view(ctx, repo, m, r.Key, spaces.None)
		return err
	})
	return out, err
}

// Leave takes away m's own role in the space. A role held through a group
// stays until an admin removes the group or m leaves it.
func (s *Service) Leave(ctx context.Context, m identity.Member, key string) (spaces.Space, error) {
	var out spaces.Space
	err := s.store.InTenant(ctx, m, func(repo spaces.Repository) error {
		r, _, err := spaces.Load(ctx, repo, m, key, spaces.None)
		if err != nil {
			return err
		}
		left, err := repo.RemoveUser(ctx, r.ID, m.UserID)
		if err != nil {
			return err
		}
		if !left {
			return apperr.ConflictError("you hold no role of your own in this space")
		}
		out, err = view(ctx, repo, m, r.Key, spaces.None)
		return err
	})
	return out, err
}

// found404 turns "nothing was there" into apperr.ErrNotFound.
func found404(found bool, err error) error {
	if err == nil && !found {
		return apperr.ErrNotFound
	}
	return err
}
