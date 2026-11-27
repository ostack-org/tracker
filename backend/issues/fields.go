package issues

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"app/identity"
	"app/platform/apperr"
	"app/platform/db/store"
	"app/spaces"
)

// Custom fields, the work item layout and statuses. As with the rest of the
// configuration, rows without a space are the organization's template and
// belong to org admins; a space adds its own on top.

// FieldTypes are the custom field types the API accepts.
var FieldTypes = []string{"text", "number", "date", "checkbox", "select", "multi_select", "user", "url"}

// LayoutKeys are the built-in fields a layout can order or hide. Title,
// description, status and assignee are always shown.
var LayoutKeys = []string{"priority", "parent", "labels", "start_date", "due_date", "reporter"}

type FieldOption struct {
	ID    string   `json:"id"`
	Name  string   `json:"name"`
	Color *string  `json:"color,omitempty"`
	Value *float64 `json:"value,omitempty"` // number fields: the value a choice stands for
}

type Field struct {
	ID          uuid.UUID     `json:"id"`
	Name        string        `json:"name"`
	Type        string        `json:"type"`
	Description *string       `json:"description"`
	Options     []FieldOption `json:"options"`
	Space       bool          `json:"space_specific"`
}

func toField(r store.ListFieldsRow) Field {
	f := Field{ID: r.ID, Name: r.Name, Type: r.Type, Description: r.Description, Space: r.SpaceID != nil, Options: []FieldOption{}}
	_ = json.Unmarshal(r.Options, &f.Options)
	return f
}

func listFields(ctx context.Context, q *store.Queries, space *uuid.UUID) ([]Field, error) {
	rows, err := q.ListFields(ctx, space)
	out := make([]Field, 0, len(rows))
	for _, r := range rows {
		out = append(out, toField(r))
	}
	return out, err
}

type FieldInput struct {
	Space       string         `json:"space"`
	Name        *string        `json:"name"`
	Type        string         `json:"type"`
	Description *string        `json:"description"`
	Options     *[]FieldOption `json:"options"` // the full list; keep ids to keep values
}

// cleanOptions checks a field's choices. Select fields pick among named
// options; a number field with options is a scale (story points 1, 2, 3, 5,
// or T-shirt sizes that stand for numbers), and its values must be on it.
// An empty list on a number field makes it free-form again.
func cleanOptions(typ string, in []FieldOption) ([]byte, error) {
	num := typ == "number"
	if !num && typ != "select" && typ != "multi_select" {
		return nil, apperr.InvalidError("only select and number fields have options")
	}
	if len(in) > 100 {
		return nil, apperr.InvalidError("at most 100 options")
	}
	seen := map[string]bool{}
	out := make([]FieldOption, 0, len(in))
	for _, o := range in {
		name := strings.TrimSpace(o.Name)
		if name == "" || len([]rune(name)) > 60 {
			return nil, apperr.InvalidError("option names must be 1-60 characters")
		}
		if seen[strings.ToLower(name)] {
			return nil, apperr.InvalidError("duplicate option " + strconv.Quote(name))
		}
		seen[strings.ToLower(name)] = true
		if o.Color != nil && !colorRE.MatchString(*o.Color) {
			return nil, apperr.InvalidError("option color must be #RRGGBB")
		}
		if num {
			if o.Value == nil {
				n, err := strconv.ParseFloat(name, 64)
				if err != nil {
					return nil, apperr.InvalidError("option " + strconv.Quote(name) + " needs a numeric value")
				}
				o.Value = &n
			}
			if math.IsNaN(*o.Value) || math.IsInf(*o.Value, 0) || math.Abs(*o.Value) > 1e12 {
				return nil, apperr.InvalidError("option values must be numbers")
			}
			key := "=" + strconv.FormatFloat(*o.Value, 'g', -1, 64)
			if seen[key] {
				return nil, apperr.InvalidError("two options have the value " + key[1:])
			}
			seen[key] = true
		} else {
			o.Value = nil
		}
		if _, err := uuid.Parse(o.ID); err != nil {
			o.ID = uuid.NewString()
		}
		out = append(out, FieldOption{o.ID, name, o.Color, o.Value})
	}
	return json.Marshal(out)
}

func (s *Service) CreateField(ctx context.Context, m identity.Member, in FieldInput) (uuid.UUID, error) {
	name, err := checkName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	if !slices.Contains(FieldTypes, in.Type) {
		return uuid.Nil, apperr.InvalidError("type must be one of " + strings.Join(FieldTypes, ", "))
	}
	opts := []byte("[]")
	if in.Options != nil {
		if opts, err = cleanOptions(in.Type, *in.Options); err != nil {
			return uuid.Nil, err
		}
	}
	var id uuid.UUID
	err = s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		id, err = q.CreateField(ctx, store.CreateFieldParams{SpaceID: sp, Name: *name, Type: in.Type, Description: blank(deref(in.Description)), Options: opts})
		return taken(err, "a field")
	})
	return id, err
}

// UpdateField renames a field, changes its description or replaces its
// options. Values of removed options are cleared. Its type is fixed.
func (s *Service) UpdateField(ctx context.Context, m identity.Member, id uuid.UUID, in FieldInput) error {
	if in.Type != "" {
		return apperr.InvalidError("type cannot change; create a new field")
	}
	name, err := checkName(in.Name, false)
	if err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		var opts []byte
		typ := ""
		if in.Options != nil {
			all, err := listFields(ctx, q, sp)
			if err != nil {
				return err
			}
			i := slices.IndexFunc(all, func(f Field) bool { return f.ID == id && f.Space == (sp != nil) })
			if i < 0 {
				return apperr.ErrNotFound
			}
			typ = all[i].Type
			if opts, err = cleanOptions(typ, *in.Options); err != nil {
				return err
			}
		}
		n, err := q.UpdateField(ctx, store.UpdateFieldParams{ID: id, SpaceID: sp, Name: name, Description: in.Description, Options: opts})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		if err != nil || opts == nil {
			return taken(err, "a field")
		}
		var keep []FieldOption
		_ = json.Unmarshal(opts, &keep)
		if typ == "number" { // values that fell off the scale are cleared
			if len(keep) == 0 {
				return nil
			}
			vals := make([]float64, len(keep))
			for i, o := range keep {
				vals[i] = *o.Value
			}
			return q.ClearOffScale(ctx, store.ClearOffScaleParams{FieldID: id, Keep: vals})
		}
		ids := make([]string, len(keep))
		for i, o := range keep {
			ids[i] = o.ID
		}
		return q.ClearRemovedOptions(ctx, store.ClearRemovedOptionsParams{FieldID: id, Keep: ids})
	})
}

func (s *Service) DeleteField(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.DeleteField(ctx, store.DeleteFieldParams{ID: id, SpaceID: sp})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

// taken turns a unique violation into a readable conflict.
func taken(err error, what string) error {
	if err != nil && strings.Contains(err.Error(), "23505") {
		return apperr.ConflictError(what + " with that name already exists")
	}
	return err
}

// --- layout ---

type LayoutItem struct {
	Key    string `json:"key"` // a LayoutKeys entry or a custom field id
	Hidden bool   `json:"hidden"`
}

type Layout struct {
	Items  []LayoutItem `json:"items"`
	Custom bool         `json:"custom"` // the space overrides the template
	Fields []Field      `json:"fields"` // custom fields that apply here
}

func parseItems(b []byte) []LayoutItem {
	var out []LayoutItem
	_ = json.Unmarshal(b, &out)
	return out
}

// effective merges a stored order with every field that applies: unknown keys
// drop out, and fields not mentioned follow in their default order.
func effective(stored []LayoutItem, fields []Field) []LayoutItem {
	known := slices.Clone(LayoutKeys)
	for _, f := range fields {
		known = append(known, f.ID.String())
	}
	out, seen := []LayoutItem{}, map[string]bool{}
	for _, it := range stored {
		if slices.Contains(known, it.Key) && !seen[it.Key] {
			seen[it.Key] = true
			out = append(out, it)
		}
	}
	for _, k := range known {
		if !seen[k] {
			out = append(out, LayoutItem{Key: k})
		}
	}
	return out
}

func loadLayout(ctx context.Context, q *store.Queries, sp *uuid.UUID) (Layout, error) {
	fields, err := listFields(ctx, q, sp)
	if err != nil {
		return Layout{}, err
	}
	var stored []LayoutItem
	custom := false
	if sp != nil {
		b, err := q.GetLayout(ctx, sp)
		if err == nil {
			stored, custom = parseItems(b), true
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return Layout{}, err
		}
	}
	if !custom {
		b, err := q.GetLayout(ctx, nil)
		if err == nil {
			stored = parseItems(b)
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return Layout{}, err
		}
	}
	return Layout{Items: effective(stored, fields), Custom: custom, Fields: fields}, nil
}

// Layout is what work items in a space show, or the organization's template
// when spaceKey is empty.
func (s *Service) Layout(ctx context.Context, m identity.Member, spaceKey string) (Layout, error) {
	var out Layout
	err := s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = loadLayout(ctx, q, sp)
		return err
	})
	return out, err
}

// SetLayout stores an order and visibility. With no items for a space, the
// space goes back to the template.
func (s *Service) SetLayout(ctx context.Context, m identity.Member, spaceKey string, items []LayoutItem) (Layout, error) {
	if len(items) > 200 {
		return Layout{}, apperr.InvalidError("too many items")
	}
	var out Layout
	err := s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		if sp != nil && items == nil {
			if err := q.DeleteLayout(ctx, sp); err != nil {
				return err
			}
		} else {
			fields, err := listFields(ctx, q, sp)
			if err != nil {
				return err
			}
			b, err := json.Marshal(effective(items, fields))
			if err != nil {
				return err
			}
			if err := q.SetLayout(ctx, store.SetLayoutParams{SpaceID: sp, Items: b}); err != nil {
				return err
			}
		}
		out, err = loadLayout(ctx, q, sp)
		return err
	})
	return out, err
}

// --- values ---

// FieldValues is fieldValues for other packages.
func FieldValues(ctx context.Context, q *store.Queries, ids []uuid.UUID) (map[uuid.UUID]map[string]any, error) {
	return fieldValues(ctx, q, ids)
}

// fieldValues reads custom field values for issues: field id to a string,
// number, bool, date (YYYY-MM-DD), user id, option id, or list of option ids.
func fieldValues(ctx context.Context, q *store.Queries, ids []uuid.UUID) (map[uuid.UUID]map[string]any, error) {
	rows, err := q.ListFieldValues(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := map[uuid.UUID]map[string]any{}
	for _, r := range rows {
		vals := out[r.IssueID]
		if vals == nil {
			vals = map[string]any{}
			out[r.IssueID] = vals
		}
		k := r.FieldID.String()
		var v any
		switch {
		case r.ValueText != nil:
			v = *r.ValueText
		case r.ValueNumber != nil:
			v = *r.ValueNumber
		case r.ValueBool != nil:
			v = *r.ValueBool
		case r.ValueDate != nil:
			v = r.ValueDate.Format(time.DateOnly)
		case r.ValueUserID != nil:
			v = r.ValueUserID.String()
		}
		if r.Type == "multi_select" {
			list, _ := vals[k].([]string)
			vals[k] = append(list, fmt.Sprint(v))
		} else {
			vals[k] = v
		}
	}
	return out, nil
}

// setFields writes custom field values (null clears one) and returns the
// history items. Only fields that apply to the issue's space are accepted.
func setFields(ctx context.Context, q *store.Queries, issue, space uuid.UUID, in map[string]json.RawMessage) ([]change, error) {
	if len(in) == 0 {
		return nil, nil
	}
	fields, err := listFields(ctx, q, &space)
	if err != nil {
		return nil, err
	}
	old, err := fieldValues(ctx, q, []uuid.UUID{issue})
	if err != nil {
		return nil, err
	}
	var changes []change
	for key, raw := range in {
		i := slices.IndexFunc(fields, func(f Field) bool { return f.ID.String() == key || strings.EqualFold(f.Name, key) })
		if i < 0 {
			return nil, apperr.InvalidError("unknown field " + strconv.Quote(key))
		}
		f := fields[i]
		vals, err := parseValue(ctx, q, space, f, raw)
		if err != nil {
			return nil, err
		}
		before := display(f, old[issue][f.ID.String()])
		if err := q.ClearFieldValue(ctx, store.ClearFieldValueParams{IssueID: issue, FieldID: f.ID}); err != nil {
			return nil, err
		}
		var after []string
		for n, v := range vals {
			v.IssueID, v.FieldID, v.Ordinal = issue, f.ID, int32(n)
			if err := q.AddFieldValue(ctx, v); err != nil {
				return nil, err
			}
			after = append(after, displayParam(f, v))
		}
		if a := strings.Join(after, ", "); a != before {
			changes = append(changes, change{field: f.Name, from: before, to: a})
		}
	}
	return changes, nil
}

func parseValue(ctx context.Context, q *store.Queries, space uuid.UUID, f Field, raw json.RawMessage) ([]store.AddFieldValueParams, error) {
	if string(raw) == "null" {
		return nil, nil
	}
	bad := func(want string) error { return apperr.InvalidError(f.Name + " must be " + want) }
	option := func(s string) (string, bool) {
		for _, o := range f.Options {
			if o.ID == s || strings.EqualFold(o.Name, s) {
				return o.ID, true
			}
		}
		return "", false
	}
	var v store.AddFieldValueParams
	switch f.Type {
	case "text", "url":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("text")
		}
		s = strings.TrimSpace(s)
		if s == "" {
			return nil, nil
		}
		if len(s) > 2000 {
			return nil, bad("at most 2000 characters")
		}
		if f.Type == "url" {
			if u, err := url.Parse(s); err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
				return nil, bad("an http(s) URL")
			}
		}
		v.ValueText = &s
	case "number":
		var n float64
		if json.Unmarshal(raw, &n) != nil {
			var s string
			if json.Unmarshal(raw, &s) != nil {
				return nil, bad("a number")
			}
			if strings.TrimSpace(s) == "" {
				return nil, nil
			}
			if id, ok := option(strings.TrimSpace(s)); ok { // a scale label, like "M"
				i := slices.IndexFunc(f.Options, func(o FieldOption) bool { return o.ID == id })
				if o := f.Options[i]; o.Value != nil {
					v.ValueNumber = o.Value
					return []store.AddFieldValueParams{v}, nil
				}
			}
			var err error
			if n, err = strconv.ParseFloat(strings.TrimSpace(s), 64); err != nil {
				return nil, bad("a number")
			}
		}
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 1e12 {
			return nil, bad("a number")
		}
		if len(f.Options) > 0 && !slices.ContainsFunc(f.Options, func(o FieldOption) bool { return o.Value != nil && *o.Value == n }) {
			names := make([]string, len(f.Options))
			for k, o := range f.Options {
				names[k] = o.Name
			}
			return nil, bad("one of " + strings.Join(names, ", "))
		}
		v.ValueNumber = &n
	case "checkbox":
		var b bool
		if json.Unmarshal(raw, &b) != nil {
			return nil, bad("true or false")
		}
		v.ValueBool = &b
	case "date":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("a date")
		}
		if s == "" {
			return nil, nil
		}
		d, err := parseDate(&s, f.Name)
		if err != nil {
			return nil, err
		}
		v.ValueDate = d
	case "user":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("a user id")
		}
		u, err := uuid.Parse(s)
		if err != nil {
			return nil, bad("a user id")
		}
		if err := checkCanSee(ctx, q, space, &u); err != nil {
			return nil, err
		}
		v.ValueUserID = &u
	case "select":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("one of its options")
		}
		id, ok := option(s)
		if !ok {
			return nil, bad("one of its options")
		}
		v.ValueText = &id
	case "multi_select":
		var list []string
		if json.Unmarshal(raw, &list) != nil {
			return nil, bad("a list of its options")
		}
		var out []store.AddFieldValueParams
		seen := map[string]bool{}
		for _, s := range list {
			id, ok := option(s)
			if !ok {
				return nil, bad("a list of its options")
			}
			if !seen[id] {
				seen[id] = true
				out = append(out, store.AddFieldValueParams{ValueText: ptr(id)})
			}
		}
		return out, nil
	default:
		return nil, apperr.InvalidError(f.Name + " cannot be set here")
	}
	return []store.AddFieldValueParams{v}, nil
}

// display renders a value for history.
func display(f Field, v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case []string:
		out := make([]string, len(x))
		for i, s := range x {
			out[i] = optionName(f, s)
		}
		return strings.Join(out, ", ")
	case string:
		if f.Type == "select" {
			return optionName(f, x)
		}
		return x
	case float64:
		for _, o := range f.Options { // a scale shows its label, like "M"
			if o.Value != nil && *o.Value == x {
				return o.Name
			}
		}
		return strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return fmt.Sprint(x)
	}
}

func displayParam(f Field, v store.AddFieldValueParams) string {
	switch {
	case v.ValueText != nil:
		return display(f, *v.ValueText)
	case v.ValueNumber != nil:
		return display(f, *v.ValueNumber)
	case v.ValueBool != nil:
		return display(f, *v.ValueBool)
	case v.ValueDate != nil:
		return v.ValueDate.Format(time.DateOnly)
	case v.ValueUserID != nil:
		return v.ValueUserID.String()
	}
	return ""
}

func optionName(f Field, id string) string {
	for _, o := range f.Options {
		if o.ID == id {
			return o.Name
		}
	}
	return id
}

// --- statuses ---

type StatusInput struct {
	Space       string  `json:"space"`
	Name        *string `json:"name"`
	Category    *string `json:"category"` // todo, in_progress or done
	Description *string `json:"description"`
}

func checkCategory(c *string) error {
	if c != nil && *c != "todo" && *c != "in_progress" && *c != "done" {
		return apperr.InvalidError("category must be todo, in_progress or done")
	}
	return nil
}

// CreateStatus adds a status reachable from any other, and places it on the
// boards that can show it.
func (s *Service) CreateStatus(ctx context.Context, m identity.Member, in StatusInput) (uuid.UUID, error) {
	name, err := checkName(in.Name, true)
	if err != nil {
		return uuid.Nil, err
	}
	if in.Category == nil {
		in.Category = ptr("in_progress")
	}
	if err := checkCategory(in.Category); err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		if id, err = q.CreateStatus(ctx, store.CreateStatusParams{SpaceID: sp, Name: *name, Description: blank(deref(in.Description)), Category: *in.Category}); err != nil {
			return taken(err, "a status")
		}
		if err := q.AddStatusSteps(ctx, id); err != nil {
			return err
		}
		if err := q.AddStatusTransitions(ctx, store.AddStatusTransitionsParams{ToStatusID: &id, Name: *name}); err != nil {
			return err
		}
		return q.AddStatusToBoards(ctx, store.AddStatusToBoardsParams{StatusID: id, SpaceID: sp, Category: *in.Category})
	})
	return id, err
}

func (s *Service) UpdateStatus(ctx context.Context, m identity.Member, id uuid.UUID, in StatusInput) error {
	name, err := checkName(in.Name, false)
	if err != nil {
		return err
	}
	if err := checkCategory(in.Category); err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, in.Space, spaces.Admin, true)
		if err != nil {
			return err
		}
		n, err := q.UpdateStatus(ctx, store.UpdateStatusParams{ID: id, SpaceID: sp, Name: name, Category: in.Category, Description: in.Description})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		if err != nil || name == nil {
			return taken(err, "a status")
		}
		return q.RenameStatusTransitions(ctx, store.RenameStatusTransitionsParams{Name: *name, StatusID: &id})
	})
}

// DeleteStatus removes an unused status from workflows and boards.
func (s *Service) DeleteStatus(ctx context.Context, m identity.Member, spaceKey string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		sp, err := scope(ctx, q, m, spaceKey, spaces.Admin, true)
		if err != nil {
			return err
		}
		st, err := q.GetStatus(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && !sameSpace(st.SpaceID, sp)) {
			return apperr.ErrNotFound
		}
		if err != nil {
			return err
		}
		if used, err := q.StatusInUse(ctx, id); err != nil || used {
			if err == nil {
				err = apperr.ConflictError("this status is in use; move its work items first")
			}
			return err
		}
		if initial, err := q.IsInitialStatus(ctx, &id); err != nil || initial {
			if err == nil {
				err = apperr.ConflictError("new work items start in this status, so it can't be deleted")
			}
			return err
		}
		if err := q.RemoveStatusSources(ctx, id); err != nil {
			return err
		}
		if err := q.RemoveStatusTransitions(ctx, &id); err != nil {
			return err
		}
		if err := q.RemoveStatusSteps(ctx, id); err != nil {
			return err
		}
		_, err = q.DeleteStatus(ctx, store.DeleteStatusParams{ID: id, SpaceID: sp})
		return inUse(err, "this status")
	})
}

func sameSpace(a, b *uuid.UUID) bool {
	return (a == nil && b == nil) || (a != nil && b != nil && *a == *b)
}
