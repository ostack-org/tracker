package issues

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	domain "app/domain/issues"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/apperr"
)

// deleted reports a delete's outcome; a foreign key violation means the row is
// still referred to.
func deleted(n int64, err error) (bool, error) {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" {
		return false, apperr.ErrInUse
	}
	return n > 0, db.MapError(err)
}

func (r repository) ResolveType(ctx context.Context, space uuid.UUID, ref string) (domain.Type, error) {
	t, err := r.q.ResolveIssueType(ctx, store.ResolveIssueTypeParams{Ref: ref, SpaceID: space})
	return domain.Type{ID: t.ID, HierarchyLevel: t.HierarchyLevel}, db.MapError(err)
}

func (r repository) ResolvePriority(ctx context.Context, space uuid.UUID, ref string) (uuid.UUID, error) {
	id, err := r.q.ResolvePriority(ctx, store.ResolvePriorityParams{Ref: ref, SpaceID: space})
	return id, db.MapError(err)
}

func (r repository) ResolveResolution(ctx context.Context, ref string) (uuid.UUID, error) {
	id, err := r.q.ResolveResolution(ctx, ref)
	return id, db.MapError(err)
}

func (r repository) Types(ctx context.Context, space *uuid.UUID) ([]domain.ConfigType, error) {
	rows, err := r.q.ListIssueTypes(ctx, space)
	out := []domain.ConfigType{}
	for _, t := range rows {
		out = append(out, domain.ConfigType{ID: t.ID, Name: t.Name, Description: t.Description, HierarchyLevel: t.HierarchyLevel, Space: t.SpaceID != nil})
	}
	return out, err
}

func (r repository) Statuses(ctx context.Context, space *uuid.UUID) ([]domain.ConfigStatus, error) {
	rows, err := r.q.ListStatuses(ctx, space)
	out := []domain.ConfigStatus{}
	for _, t := range rows {
		out = append(out, domain.ConfigStatus{ID: t.ID, Name: t.Name, Description: t.Description, Category: t.Category, Color: t.Color, Space: t.SpaceID != nil})
	}
	return out, err
}

func (r repository) Priorities(ctx context.Context, space *uuid.UUID) ([]domain.ConfigPriority, error) {
	rows, err := r.q.ListPriorities(ctx, space)
	out := []domain.ConfigPriority{}
	for _, t := range rows {
		out = append(out, domain.ConfigPriority{ID: t.ID, Name: t.Name, Color: t.Color, SortOrder: t.SortOrder, Space: t.SpaceID != nil})
	}
	return out, err
}

func (r repository) Resolutions(ctx context.Context) ([]domain.ConfigResolution, error) {
	rows, err := r.q.ListResolutions(ctx)
	out := []domain.ConfigResolution{}
	for _, t := range rows {
		out = append(out, domain.ConfigResolution{ID: t.ID, Name: t.Name, Description: t.Description})
	}
	return out, err
}

func (r repository) CreateType(ctx context.Context, space *uuid.UUID, name string, description *string, level int32) (uuid.UUID, error) {
	return r.q.CreateIssueType(ctx, store.CreateIssueTypeParams{SpaceID: space, Name: name, Description: description, HierarchyLevel: level})
}

func (r repository) UpdateType(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, description *string) (bool, error) {
	n, err := r.q.UpdateIssueType(ctx, store.UpdateIssueTypeParams{ID: id, SpaceID: space, Name: name, Description: description})
	return n > 0, err
}

func (r repository) DeleteType(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error) {
	return deleted(r.q.DeleteIssueType(ctx, store.DeleteIssueTypeParams{ID: id, SpaceID: space}))
}

func (r repository) CreatePriority(ctx context.Context, space *uuid.UUID, name string, color *string, order *int32) (uuid.UUID, error) {
	return r.q.CreatePriority(ctx, store.CreatePriorityParams{SpaceID: space, Name: name, Color: color, SortOrder: order})
}

func (r repository) UpdatePriority(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, color *string, order *int32) (bool, error) {
	n, err := r.q.UpdatePriority(ctx, store.UpdatePriorityParams{ID: id, SpaceID: space, Name: name, Color: color, SortOrder: order})
	return n > 0, err
}

func (r repository) DeletePriority(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error) {
	return deleted(r.q.DeletePriority(ctx, store.DeletePriorityParams{ID: id, SpaceID: space}))
}

// --- statuses ---

func (r repository) Status(ctx context.Context, id uuid.UUID) (*uuid.UUID, error) {
	s, err := r.q.GetStatus(ctx, id)
	return s.SpaceID, db.MapError(err)
}

func (r repository) CreateStatus(ctx context.Context, space *uuid.UUID, name string, description *string, category string) (uuid.UUID, error) {
	id, err := r.q.CreateStatus(ctx, store.CreateStatusParams{SpaceID: space, Name: name, Description: description, Category: category})
	return id, db.MapError(err)
}

func (r repository) OfferStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID, name, category string) error {
	if err := r.q.AddStatusSteps(ctx, id); err != nil {
		return err
	}
	if err := r.q.AddStatusTransitions(ctx, store.AddStatusTransitionsParams{ToStatusID: &id, Name: name}); err != nil {
		return err
	}
	return r.q.AddStatusToBoards(ctx, store.AddStatusToBoardsParams{StatusID: id, SpaceID: space, Category: category})
}

func (r repository) UpdateStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID, ch domain.StatusChange) (bool, error) {
	n, err := r.q.UpdateStatus(ctx, store.UpdateStatusParams{ID: id, SpaceID: space, Name: ch.Name, Category: ch.Category,
		Description: ch.Description, Color: ch.Color})
	return n > 0, db.MapError(err)
}

func (r repository) RenameStatusTransitions(ctx context.Context, id uuid.UUID, name string) error {
	return r.q.RenameStatusTransitions(ctx, store.RenameStatusTransitionsParams{Name: name, StatusID: id})
}

func (r repository) StatusInUse(ctx context.Context, id uuid.UUID) (bool, error) {
	return r.q.StatusInUse(ctx, id)
}

func (r repository) IsInitialStatus(ctx context.Context, id uuid.UUID) (bool, error) {
	return r.q.IsInitialStatus(ctx, &id)
}

func (r repository) DeleteStatus(ctx context.Context, space *uuid.UUID, id uuid.UUID) error {
	if err := r.q.RemoveStatusSources(ctx, id); err != nil {
		return err
	}
	if err := r.q.RemoveStatusTransitions(ctx, &id); err != nil {
		return err
	}
	if err := r.q.RemoveStatusSteps(ctx, id); err != nil {
		return err
	}
	_, err := deleted(r.q.DeleteStatus(ctx, store.DeleteStatusParams{ID: id, SpaceID: space}))
	return err
}
