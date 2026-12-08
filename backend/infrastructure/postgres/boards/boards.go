package boards

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"

	domain "app/domain/boards"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/uuid"
)

// A board's filter is shared with whoever can see the board.
const boardSharing = `[{"type":"board"}]`

func (r repository) SpaceIDs(ctx context.Context, keys []string) (map[string]uuid.UUID, error) {
	rows, err := r.q.SpaceIDsByKey(ctx, keys)
	out := map[string]uuid.UUID{}
	for _, s := range rows {
		out[s.Key] = s.ID
	}
	return out, err
}

func (r repository) SpaceKeys(ctx context.Context, ids []uuid.UUID) ([]string, error) {
	rows, err := r.q.SpaceKeysByID(ctx, ids)
	out := []string{}
	for _, s := range rows {
		out = append(out, s.Key)
	}
	return out, err
}

func (r repository) List(ctx context.Context, space *uuid.UUID) ([]domain.Summary, error) {
	rows, err := r.q.ListBoards(ctx, space)
	var out []domain.Summary
	for _, b := range rows {
		sum := domain.Summary{ID: b.ID, Name: b.Name, Type: b.Type, Space: b.SpaceKey}
		if b.SprintID != nil && b.SprintName != nil {
			sum.ActiveSprint = &domain.SprintRef{ID: *b.SprintID, Name: *b.SprintName}
		}
		out = append(out, sum)
	}
	return out, err
}

func (r repository) Board(ctx context.Context, id uuid.UUID) (domain.Record, error) {
	b, err := r.q.GetBoard(ctx, id)
	if err != nil {
		return domain.Record{}, db.MapError(err)
	}
	out := domain.Record{ID: b.ID, Name: b.Name, Type: b.Type, SpaceID: b.SpaceID, SpaceKey: b.SpaceKey,
		FilterID: b.FilterID, Request: b.Request}
	_ = json.Unmarshal(b.Settings, &out.Settings) // unreadable settings count as none
	if len(b.Criteria) > 0 {
		err = json.Unmarshal(b.Criteria, &out.Criteria)
	}
	return out, err
}

func (r repository) CreateFilter(ctx context.Context, name string, request *string, criteria domain.StoredCriteria) (uuid.UUID, error) {
	raw, err := json.Marshal(criteria)
	if err != nil {
		return uuid.Nil, err
	}
	return r.q.CreateFilter(ctx, store.CreateFilterParams{Name: name, Request: request, Criteria: raw, Sharing: []byte(boardSharing)})
}

func (r repository) UpdateFilter(ctx context.Context, filter uuid.UUID, request *string, criteria domain.StoredCriteria) error {
	raw, err := json.Marshal(criteria)
	if err != nil {
		return err
	}
	return r.q.UpdateFilterCriteria(ctx, store.UpdateFilterCriteriaParams{ID: filter, Request: request, Criteria: raw})
}

func (r repository) Create(ctx context.Context, space, filter uuid.UUID, name, boardType string) (uuid.UUID, error) {
	return r.q.CreateBoard(ctx, store.CreateBoardParams{SpaceID: &space, FilterID: &filter, Name: name, Type: boardType})
}

func (r repository) Rename(ctx context.Context, id uuid.UUID, name string) error {
	return r.q.RenameBoard(ctx, store.RenameBoardParams{ID: id, Name: name})
}

func (r repository) SaveSettings(ctx context.Context, id uuid.UUID, settings domain.Settings) error {
	raw, err := json.Marshal(settings)
	if err != nil {
		return err
	}
	return r.q.SetBoardSettings(ctx, store.SetBoardSettingsParams{ID: id, Settings: raw})
}

func (r repository) Delete(ctx context.Context, id uuid.UUID) error { return r.q.DeleteBoard(ctx, id) }

func (r repository) StoryPointsField(ctx context.Context) (uuid.UUID, error) {
	id, err := r.q.StoryPointsField(ctx)
	return id, db.MapError(err)
}

func (r repository) Columns(ctx context.Context, board uuid.UUID) ([]domain.Column, error) {
	cols, err := r.q.ListColumns(ctx, board)
	if err != nil {
		return nil, err
	}
	statuses, err := r.q.ListColumnStatuses(ctx, board)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Column, len(cols))
	for i, c := range cols {
		out[i] = domain.Column{ID: c.ID, Name: c.Name, WipMin: c.WipMin, WipMax: c.WipMax, Statuses: []domain.Status{}}
		for _, s := range statuses {
			if s.ColumnID == c.ID {
				out[i].Statuses = append(out[i].Statuses, domain.Status{ID: s.ID, Name: s.Name, Category: s.Category, Color: s.Color})
			}
		}
	}
	return out, nil
}

func (r repository) Statuses(ctx context.Context, spaceIDs []uuid.UUID) ([]domain.Status, error) {
	rows, err := r.q.BoardStatuses(ctx, spaceIDs)
	var out []domain.Status
	for _, s := range rows {
		out = append(out, domain.Status{ID: s.ID, Name: s.Name, Category: s.Category, Color: s.Color})
	}
	return out, err
}

func (r repository) AddColumn(ctx context.Context, board uuid.UUID, c domain.NewColumn) error {
	column, err := r.q.CreateColumn(ctx, store.CreateColumnParams{BoardID: board, Name: c.Name, Position: c.Position, WipMin: c.WipMin, WipMax: c.WipMax})
	if err != nil {
		return err
	}
	for _, status := range c.Statuses {
		if err := r.q.MapColumnStatus(ctx, store.MapColumnStatusParams{BoardID: board, ColumnID: column, StatusID: status}); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) DeleteColumns(ctx context.Context, board uuid.UUID) error {
	return r.q.DeleteColumns(ctx, board)
}

// cardParams adapts a query to SQL, which wants empty arrays rather than null
// and a literal text for its LIKE pattern.
func cardParams(q domain.CardQuery) store.BoardCardsParams {
	p := store.BoardCardsParams{
		SpaceIds: orEmpty(q.SpaceIDs), Types: orEmpty(q.Types), Statuses: orEmpty(q.Statuses), Categories: orEmpty(q.Categories),
		Priorities: orEmpty(q.Priorities), Labels: orEmpty(q.Labels), FilterAssignee: q.FilterAssignee,
		Assignees: orEmpty(q.Assignees), Unassigned: q.Unassigned, MinLevel: q.MinLevel, MaxLevel: q.MaxLevel,
		SprintID: q.SprintID, Backlog: q.Backlog, DoneSince: q.DoneSince, Recent: q.Recent, Off: q.Offset, Lim: q.Limit,
	}
	if q.Text != "" {
		t := strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(q.Text)
		p.Text = &t
	}
	return p
}

func orEmpty[T any](v []T) []T {
	if v == nil {
		return []T{}
	}
	return v
}

func (r repository) Cards(ctx context.Context, q domain.CardQuery) ([]domain.Card, error) {
	rows, err := r.q.BoardCards(ctx, cardParams(q))
	if err != nil {
		return nil, err
	}
	out := make([]domain.Card, 0, len(rows))
	for _, c := range rows {
		card := domain.Card{ID: c.ID, Key: c.Key, Title: c.Title, Type: c.TypeName, HierarchyLevel: c.HierarchyLevel,
			Status:   domain.Status{ID: c.StatusID, Name: c.StatusName, Category: c.StatusCategory, Color: c.StatusColor},
			Priority: c.PriorityName, PriorityColor: c.PriorityColor, Assignee: spaces.PersonOf(c.AssigneeID, c.AssigneeName),
			SprintID: c.SprintID, Rank: c.Rank,
			Version: c.Version, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt, ResolvedAt: c.ResolvedAt}
		if c.ParentNumber != nil {
			card.Parent = &domain.ParentRef{Key: deref(c.ParentSpaceKey) + "-" + strconv.FormatInt(*c.ParentNumber, 10), Title: deref(c.ParentTitle)}
		}
		out = append(out, card)
	}
	return out, nil
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
