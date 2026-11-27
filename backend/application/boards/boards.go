package boards

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"

	domain "app/domain/boards"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// settings falls back to the default card fields, plus story points while the
// organization has that field.
func settings(ctx context.Context, repo domain.Repository, chosen domain.Settings) (domain.Settings, error) {
	if chosen.CardFields != nil {
		return chosen, nil
	}
	chosen.CardFields = domain.DefaultCardFields()
	id, err := repo.StoryPointsField(ctx)
	if err == nil {
		chosen.CardFields = append(chosen.CardFields, id.String())
	} else if !errors.Is(err, apperr.ErrNotFound) {
		return chosen, err
	}
	return chosen, nil
}

func view(ctx context.Context, repo domain.Repository, b openedBoard) (domain.Board, error) {
	cols, err := repo.Columns(ctx, b.ID)
	if err != nil {
		return domain.Board{}, err
	}
	st, err := settings(ctx, repo, b.Settings)
	return domain.Board{ID: b.ID, Name: b.Name, Type: b.Type, Space: b.SpaceKey, Request: b.Request,
		Criteria: b.Criteria.Criteria, Columns: cols, Settings: st, Permission: b.access.Level}, err
}

// reload reads a board back after changing it.
func reload(ctx context.Context, t Tx, m identity.Member, id uuid.UUID) (domain.Board, error) {
	b, err := open(ctx, t, m, id, spaces.View, false)
	if err != nil {
		return domain.Board{}, err
	}
	return view(ctx, t.Boards(), b)
}

func addColumns(ctx context.Context, repo domain.Repository, board uuid.UUID, columns []domain.NewColumn) error {
	for _, c := range columns {
		if err := repo.AddColumn(ctx, board, c); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) List(ctx context.Context, m identity.Member, spaceKey string) ([]domain.Summary, error) {
	out := []domain.Summary{}
	err := s.tx(ctx, m, func(t Tx) error {
		var space *uuid.UUID
		if spaceKey != "" {
			a, err := spaces.Check(ctx, t.Spaces(), m, spaceKey, spaces.View, false)
			if err != nil {
				return err
			}
			space = &a.ID
		}
		boards, err := t.Boards().List(ctx, space)
		out = append(out, boards...)
		return err
	})
	return out, err
}

func (s *Service) Get(ctx context.Context, m identity.Member, id uuid.UUID) (domain.Board, error) {
	var out domain.Board
	err := s.onBoard(ctx, m, id, spaces.View, false, func(t Tx, b openedBoard) (err error) {
		out, err = view(ctx, t.Boards(), b)
		return err
	})
	return out, err
}

// Create makes a board with one column per status its spaces can use.
func (s *Service) Create(ctx context.Context, m identity.Member, in domain.NewBoard) (domain.Board, error) {
	in, err := in.Prepare()
	if err != nil {
		return domain.Board{}, err
	}
	var out domain.Board
	err = s.tx(ctx, m, func(t Tx) error {
		repo := t.Boards()
		a, err := spaces.Check(ctx, t.Spaces(), m, in.Space, spaces.Edit, true)
		if err != nil {
			return err
		}
		c := domain.Criteria{Spaces: []string{a.Key}}
		if in.Criteria != nil {
			c = *in.Criteria
		}
		criteria, err := domain.Normalize(ctx, repo, c)
		if err != nil {
			return err
		}
		filter, err := repo.CreateFilter(ctx, in.Name, domain.Blank(in.Request), criteria)
		if err != nil {
			return err
		}
		id, err := repo.Create(ctx, a.ID, filter, in.Name, in.Type)
		if err != nil {
			return err
		}
		ids := criteria.SpaceIDs
		if len(ids) == 0 {
			ids = []uuid.UUID{a.ID}
		}
		statuses, err := repo.Statuses(ctx, ids)
		if err != nil {
			return err
		}
		if err := addColumns(ctx, repo, id, domain.ColumnPerStatus(statuses)); err != nil {
			return err
		}
		out, err = reload(ctx, t, m, id)
		return err
	})
	return out, err
}

// Update renames a board or changes what it shows. Space administrators only.
func (s *Service) Update(ctx context.Context, m identity.Member, id uuid.UUID, in domain.Changes) (domain.Board, error) {
	var out domain.Board
	err := s.onBoard(ctx, m, id, spaces.Admin, true, func(t Tx, b openedBoard) error {
		repo := t.Boards()
		if in.Name != nil {
			name, err := domain.CleanName(*in.Name)
			if err != nil {
				return err
			}
			if err := repo.Rename(ctx, id, name); err != nil {
				return err
			}
		}
		if in.Settings != nil {
			chosen, err := in.Settings.Chosen()
			if err != nil {
				return err
			}
			if err := repo.SaveSettings(ctx, id, chosen); err != nil {
				return err
			}
		}
		if in.Criteria != nil && b.FilterID != nil {
			criteria, err := domain.Normalize(ctx, repo, *in.Criteria)
			if err != nil {
				return err
			}
			request := b.Request
			if in.Request != nil {
				request = domain.Blank(in.Request)
			}
			if err := repo.UpdateFilter(ctx, *b.FilterID, request, criteria); err != nil {
				return err
			}
		}
		var err error
		out, err = reload(ctx, t, m, id)
		return err
	})
	return out, err
}

func (s *Service) Delete(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.onBoard(ctx, m, id, spaces.Admin, true, func(t Tx, _ openedBoard) error {
		return t.Boards().Delete(ctx, id)
	})
}

// SetColumns replaces the board's columns. A status sits in at most one
// column; unmapped statuses do not show.
func (s *Service) SetColumns(ctx context.Context, m identity.Member, id uuid.UUID, in []domain.ColumnInput) (domain.Board, error) {
	if len(in) == 0 || len(in) > 30 {
		return domain.Board{}, apperr.InvalidError("a board needs 1-30 columns")
	}
	var out domain.Board
	err := s.onBoard(ctx, m, id, spaces.Admin, true, func(t Tx, b openedBoard) error {
		repo := t.Boards()
		known, err := repo.Statuses(ctx, b.StatusSpaces())
		if err != nil {
			return err
		}
		columns, err := domain.PlanColumns(in, known)
		if err != nil {
			return err
		}
		if err := repo.DeleteColumns(ctx, id); err != nil {
			return err
		}
		if err := addColumns(ctx, repo, id, columns); err != nil {
			return err
		}
		out, err = view(ctx, repo, b)
		return err
	})
	return out, err
}

// columnStatuses are the statuses of one of the board's columns.
func columnStatuses(ctx context.Context, repo domain.Repository, board, column uuid.UUID) ([]uuid.UUID, error) {
	cols, err := repo.Columns(ctx, board)
	if err != nil {
		return nil, err
	}
	i := slices.IndexFunc(cols, func(c domain.Column) bool { return c.ID == column })
	if i < 0 {
		return nil, apperr.InvalidError("no such column on this board")
	}
	var out []uuid.UUID
	for _, st := range cols[i].Statuses {
		out = append(out, st.ID)
	}
	return out, nil
}
