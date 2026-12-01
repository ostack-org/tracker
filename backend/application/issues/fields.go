package issues

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// setFields writes custom field values (null clears one) and returns the
// history items. Only fields that apply to the issue's space are accepted.
func setFields(ctx context.Context, repo domain.Repository, issue, space uuid.UUID, in map[string]json.RawMessage) ([]domain.Change, error) {
	if len(in) == 0 {
		return nil, nil
	}
	fields, err := repo.Fields(ctx, &space)
	if err != nil {
		return nil, err
	}
	stored, err := repo.Values(ctx, []uuid.UUID{issue})
	if err != nil {
		return nil, err
	}
	old := domain.CollectValues(stored)[issue]
	var changes []domain.Change
	for key, raw := range in {
		f, ok := domain.FindField(fields, key)
		if !ok {
			return nil, apperr.InvalidError("unknown field " + strconv.Quote(key))
		}
		vals, err := f.Parse(raw)
		if err != nil {
			return nil, err
		}
		for _, v := range vals {
			if err := checkCanSee(ctx, repo, space, v.UserID); err != nil {
				return nil, err
			}
		}
		before := f.Display(old[f.ID.String()])
		if err := repo.SetValues(ctx, issue, f.ID, vals); err != nil {
			return nil, err
		}
		var after []string
		for _, v := range vals {
			after = append(after, f.DisplayValue(v))
		}
		if a := strings.Join(after, ", "); a != before {
			changes = append(changes, domain.Change{Field: f.Name, From: before, To: a})
		}
	}
	return changes, nil
}

// taken turns a unique violation into a readable conflict.
func taken(err error, what string) error {
	if errors.Is(err, apperr.ErrConflict) {
		return apperr.ConflictError(what + " with that name already exists")
	}
	return err
}

func (s *Service) CreateField(ctx context.Context, m identity.Member, in domain.FieldInput) (uuid.UUID, error) {
	name, err := domain.CleanName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	if !slices.Contains(domain.FieldTypes, in.Type) {
		return uuid.Nil, apperr.InvalidError("type must be one of " + strings.Join(domain.FieldTypes, ", "))
	}
	options := []domain.FieldOption{}
	if in.Options != nil {
		if options, err = domain.CleanOptions(in.Type, *in.Options); err != nil {
			return uuid.Nil, err
		}
	}
	var id uuid.UUID
	err = s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		id, err = repo.CreateField(ctx, sp, domain.Field{Name: *name, Type: in.Type, Description: domain.Blank(deref(in.Description)), Options: options})
		return taken(err, "a field")
	})
	return id, err
}

// UpdateField renames a field, changes its description or replaces its
// options. Values of removed options are cleared. Its type is fixed.
func (s *Service) UpdateField(ctx context.Context, m identity.Member, id uuid.UUID, in domain.FieldInput) error {
	if in.Type != "" {
		return apperr.InvalidError("type cannot change; create a new field")
	}
	name, err := domain.CleanName(in.Name, false)
	if err != nil {
		return err
	}
	return s.configure(ctx, m, in.Space, func(repo domain.Repository, sp *uuid.UUID) error {
		var options []domain.FieldOption // nil keeps them
		typ := ""
		if in.Options != nil {
			all, err := repo.Fields(ctx, sp)
			if err != nil {
				return err
			}
			i := slices.IndexFunc(all, func(f domain.Field) bool { return f.ID == id && f.Space == (sp != nil) })
			if i < 0 {
				return apperr.ErrNotFound
			}
			typ = all[i].Type
			if options, err = domain.CleanOptions(typ, *in.Options); err != nil {
				return err
			}
		}
		if err := found(repo.UpdateField(ctx, sp, id, name, in.Description, options)); err != nil || options == nil {
			return taken(err, "a field")
		}
		if typ == "number" { // values that fell off the scale are cleared
			if len(options) == 0 {
				return nil
			}
			keep := make([]float64, len(options))
			for i, o := range options {
				keep[i] = *o.Value
			}
			return repo.ClearOffScale(ctx, id, keep)
		}
		keep := make([]string, len(options))
		for i, o := range options {
			keep[i] = o.ID
		}
		return repo.ClearRemovedOptions(ctx, id, keep)
	})
}

func (s *Service) DeleteField(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		return found(repo.DeleteField(ctx, sp, id))
	})
}

// checkRequired refuses a new issue that leaves a field its space's layout
// requires empty.
func checkRequired(ctx context.Context, repo domain.Repository, issue, space uuid.UUID, level int, labels []string) error {
	l, err := loadLayout(ctx, repo, &space)
	if err != nil {
		return err
	}
	values, err := repo.Values(ctx, []uuid.UUID{issue})
	if err != nil {
		return err
	}
	filled := map[uuid.UUID]bool{}
	for _, v := range values {
		filled[v.FieldID] = true
	}
	return domain.MissingRequired(l.Items, l.Fields, level, labels, filled)
}

func loadLayout(ctx context.Context, repo domain.Repository, sp *uuid.UUID) (domain.Layout, error) {
	fields, err := repo.Fields(ctx, sp)
	if err != nil {
		return domain.Layout{}, err
	}
	var stored []domain.LayoutItem
	custom := false
	if sp != nil {
		items, err := repo.Layout(ctx, sp)
		if err == nil {
			stored, custom = items, true
		} else if !errors.Is(err, apperr.ErrNotFound) {
			return domain.Layout{}, err
		}
	}
	if !custom {
		items, err := repo.Layout(ctx, nil)
		if err == nil {
			stored = items
		} else if !errors.Is(err, apperr.ErrNotFound) {
			return domain.Layout{}, err
		}
	}
	return domain.Layout{Items: domain.EffectiveLayout(stored, fields), Custom: custom, Fields: fields}, nil
}

// Layout is what work items in a space show, or the organization's template
// when spaceKey is empty.
func (s *Service) Layout(ctx context.Context, m identity.Member, spaceKey string) (domain.Layout, error) {
	var out domain.Layout
	err := s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		space, err := scope(ctx, sp, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = loadLayout(ctx, repo, space)
		return err
	})
	return out, err
}

// SetLayout stores an order and visibility. With no items for a space, the
// space goes back to the template.
func (s *Service) SetLayout(ctx context.Context, m identity.Member, spaceKey string, items []domain.LayoutItem) (domain.Layout, error) {
	if len(items) > 200 {
		return domain.Layout{}, apperr.InvalidError("too many items")
	}
	var out domain.Layout
	if err := domain.CheckLayout(items); err != nil {
		return domain.Layout{}, err
	}
	err := s.configure(ctx, m, spaceKey, func(repo domain.Repository, sp *uuid.UUID) error {
		if sp != nil && items == nil {
			if err := repo.DeleteLayout(ctx, sp); err != nil {
				return err
			}
		} else {
			fields, err := repo.Fields(ctx, sp)
			if err != nil {
				return err
			}
			if err := repo.SetLayout(ctx, sp, domain.EffectiveLayout(items, fields)); err != nil {
				return err
			}
		}
		var err error
		out, err = loadLayout(ctx, repo, sp)
		return err
	})
	return out, err
}
