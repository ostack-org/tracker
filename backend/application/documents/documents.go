package documents

import (
	"context"

	"github.com/google/uuid"

	documents "app/domain/documents"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// List returns a space's groups and documents, in order.
func (s *Service) List(ctx context.Context, m identity.Member, key string) (documents.Tree, error) {
	out := documents.Tree{Groups: []documents.Group{}, Documents: []documents.Summary{}}
	err := s.in(ctx, m, key, spaces.View, false, func(repo documents.Repository, a spaces.Access) error {
		groups, err := repo.Groups(ctx, a.ID)
		if err != nil {
			return err
		}
		out.Groups = append(out.Groups, groups...)
		docs, err := repo.Documents(ctx, a.ID)
		out.Documents = append(out.Documents, docs...)
		return err
	})
	return out, err
}

func get(ctx context.Context, repo documents.Repository, a spaces.Access, id uuid.UUID) (documents.Document, error) {
	d, err := repo.Document(ctx, a.ID, id)
	if err != nil {
		return documents.Document{}, err
	}
	d.Space = a.Key
	return d, nil
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string, id uuid.UUID) (documents.Document, error) {
	var out documents.Document
	err := s.in(ctx, m, key, spaces.View, false, func(repo documents.Repository, a spaces.Access) (err error) {
		out, err = get(ctx, repo, a, id)
		return err
	})
	return out, err
}

// Create adds a document at the end of the space and shows the Documents tab.
func (s *Service) Create(ctx context.Context, m identity.Member, key string, draft documents.Draft) (documents.Document, error) {
	draft, err := draft.Prepare()
	if err != nil {
		return documents.Document{}, err
	}
	var out documents.Document
	err = s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		id, err := repo.Create(ctx, a.ID, draft)
		if err != nil {
			return err
		}
		if err := repo.SetTab(ctx, a.ID, true); err != nil {
			return err
		}
		out, err = get(ctx, repo, a, id)
		return err
	})
	return out, err
}

// Update changes the given fields.
func (s *Service) Update(ctx context.Context, m identity.Member, key string, id uuid.UUID, changes documents.Changes) (documents.Document, error) {
	var out documents.Document
	err := s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		current, err := get(ctx, repo, a, id)
		if err != nil {
			return err
		}
		next, err := current.Apply(changes)
		if err != nil {
			return err
		}
		saved, err := repo.Save(ctx, a.ID, next)
		if err != nil {
			return err
		}
		if !saved {
			return documents.ErrStale
		}
		out, err = get(ctx, repo, a, id)
		return err
	})
	return out, err
}

func (s *Service) Delete(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		return found(repo.Delete(ctx, a.ID, id))
	})
}

// CreateGroup adds a group at the end and shows the Documents tab.
func (s *Service) CreateGroup(ctx context.Context, m identity.Member, key, name string) (documents.Group, error) {
	name, err := documents.CleanGroupName(name)
	if err != nil {
		return documents.Group{}, err
	}
	var out documents.Group
	err = s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		g, err := repo.CreateGroup(ctx, a.ID, name)
		if err != nil {
			return err
		}
		out = g
		return repo.SetTab(ctx, a.ID, true)
	})
	return out, err
}

func (s *Service) UpdateGroup(ctx context.Context, m identity.Member, key string, id uuid.UUID, changes documents.GroupChanges) error {
	if changes.Name != nil {
		n, err := documents.CleanGroupName(*changes.Name)
		if err != nil {
			return err
		}
		changes.Name = &n
	}
	return s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		return found(repo.UpdateGroup(ctx, a.ID, id, changes))
	})
}

// DeleteGroup removes a group; its documents stay, ungrouped.
func (s *Service) DeleteGroup(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		return found(repo.DeleteGroup(ctx, a.ID, id))
	})
}

// SetTab shows or hides the space's Documents tab. Documents are kept.
func (s *Service) SetTab(ctx context.Context, m identity.Member, key string, on bool) error {
	return s.edit(ctx, m, key, func(repo documents.Repository, a spaces.Access) error {
		return repo.SetTab(ctx, a.ID, on)
	})
}

// found turns "nothing was there" into apperr.ErrNotFound.
func found(ok bool, err error) error {
	if err == nil && !ok {
		return apperr.ErrNotFound
	}
	return err
}
