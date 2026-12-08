package issues

import (
	"context"
	"encoding/json"

	domain "app/domain/issues"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/uuid"
)

func (r repository) Fields(ctx context.Context, space *uuid.UUID) ([]domain.Field, error) {
	rows, err := r.q.ListFields(ctx, space)
	out := make([]domain.Field, 0, len(rows))
	for _, f := range rows {
		types := f.IssueTypeIds
		if types == nil {
			types = []uuid.UUID{}
		}
		out = append(out, domain.Field{ID: f.ID, Name: f.Name, Type: f.Type, Description: f.Description,
			Space: f.SpaceID != nil, Options: domain.UnmarshalOptions(f.Options), IssueTypes: types})
	}
	return out, err
}

func (r repository) CreateField(ctx context.Context, space *uuid.UUID, f domain.Field) (uuid.UUID, error) {
	options, err := json.Marshal(f.Options)
	if err != nil {
		return uuid.Nil, err
	}
	id, err := r.q.CreateField(ctx, store.CreateFieldParams{SpaceID: space, Name: f.Name, Type: f.Type, Description: f.Description, Options: options,
		IssueTypeIds: allTypesAsNull(f.IssueTypes)})
	return id, db.MapError(err)
}

func (r repository) UpdateField(ctx context.Context, space *uuid.UUID, id uuid.UUID, c domain.FieldChanges) (bool, error) {
	var raw []byte // nil keeps the options
	if c.Options != nil {
		var err error
		if raw, err = json.Marshal(c.Options); err != nil {
			return false, err
		}
	}
	p := store.UpdateFieldParams{ID: id, SpaceID: space, Name: c.Name, Description: c.Description, Options: raw}
	if c.IssueTypes != nil {
		p.SetIssueTypes, p.IssueTypeIds = true, allTypesAsNull(*c.IssueTypes)
	}
	n, err := r.q.UpdateField(ctx, p)
	return n > 0, db.MapError(err)
}

// allTypesAsNull stores "every type" as NULL, so a field limited to types
// that are later deleted applies to none rather than to all.
func allTypesAsNull(types []uuid.UUID) []uuid.UUID {
	if len(types) == 0 {
		return nil
	}
	return types
}

func (r repository) DeleteField(ctx context.Context, space *uuid.UUID, id uuid.UUID) (bool, error) {
	n, err := r.q.DeleteField(ctx, store.DeleteFieldParams{ID: id, SpaceID: space})
	return n > 0, err
}

func (r repository) ClearOffScale(ctx context.Context, field uuid.UUID, keep []float64) error {
	return r.q.ClearOffScale(ctx, store.ClearOffScaleParams{FieldID: field, Keep: keep})
}

func (r repository) ClearRemovedOptions(ctx context.Context, field uuid.UUID, keep []string) error {
	return r.q.ClearRemovedOptions(ctx, store.ClearRemovedOptionsParams{FieldID: field, Keep: keep})
}

func (r repository) Values(ctx context.Context, issues []uuid.UUID) ([]domain.StoredValue, error) {
	rows, err := r.q.ListFieldValues(ctx, issues)
	var out []domain.StoredValue
	for _, v := range rows {
		out = append(out, domain.StoredValue{IssueID: v.IssueID, FieldID: v.FieldID, Type: v.Type,
			Value: domain.Value{Text: v.ValueText, Number: v.ValueNumber, Bool: v.ValueBool, Date: v.ValueDate, UserID: v.ValueUserID}})
	}
	return out, err
}

func (r repository) SetValues(ctx context.Context, issue, field uuid.UUID, values []domain.Value) error {
	if err := r.q.ClearFieldValue(ctx, store.ClearFieldValueParams{IssueID: issue, FieldID: field}); err != nil {
		return err
	}
	for i, v := range values {
		if err := r.q.AddFieldValue(ctx, store.AddFieldValueParams{IssueID: issue, FieldID: field, Ordinal: int32(i),
			ValueText: v.Text, ValueNumber: v.Number, ValueBool: v.Bool, ValueDate: v.Date, ValueUserID: v.UserID}); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) Layout(ctx context.Context, space *uuid.UUID) ([]domain.LayoutItem, error) {
	raw, err := r.q.GetLayout(ctx, space)
	if err != nil {
		return nil, db.MapError(err)
	}
	var out []domain.LayoutItem
	_ = json.Unmarshal(raw, &out) // an unreadable layout counts as empty
	return out, nil
}

func (r repository) SetLayout(ctx context.Context, space *uuid.UUID, items []domain.LayoutItem) error {
	raw, err := json.Marshal(items)
	if err != nil {
		return err
	}
	return r.q.SetLayout(ctx, store.SetLayoutParams{SpaceID: space, Items: raw})
}

func (r repository) DeleteLayout(ctx context.Context, space *uuid.UUID) error {
	return r.q.DeleteLayout(ctx, space)
}
