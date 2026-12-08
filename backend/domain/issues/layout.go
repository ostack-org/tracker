package issues

import (
	"slices"
	"strconv"
	"strings"

	"app/shared/apperr"
	"app/shared/uuid"
)

// LayoutKeys are the built-in fields a layout can order or hide. Title,
// description, status and assignee are always shown.
var LayoutKeys = []string{"priority", "parent", "labels", "reporter"}

// RequirableKeys are the built-in fields a layout can make required. Priority
// and reporter always get a default, and a top-level item has no parent, so
// only labels and custom fields can be.
var RequirableKeys = []string{"labels"}

type LayoutItem struct {
	Key      string `json:"key"` // a LayoutKeys entry or a custom field id
	Hidden   bool   `json:"hidden"`
	Required bool   `json:"required"` // a new work item must fill it
}

type Layout struct {
	Items  []LayoutItem `json:"items"`
	Custom bool         `json:"custom"` // the space overrides the template
	Fields []Field      `json:"fields"` // custom fields that apply here
}

// EffectiveLayout merges a stored order with every field that applies: unknown
// keys drop out, and fields not mentioned follow in their default order.
func EffectiveLayout(stored []LayoutItem, fields []Field) []LayoutItem {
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

// CheckLayout refuses a required field that can't be required or is hidden,
// since nobody could fill it in.
func CheckLayout(items []LayoutItem) error {
	for _, it := range items {
		if !it.Required {
			continue
		}
		if _, err := uuid.Parse(it.Key); err != nil && !slices.Contains(RequirableKeys, it.Key) {
			return apperr.InvalidError(it.Key + " can't be required")
		}
		if it.Hidden {
			return apperr.InvalidError("a hidden field can't be required")
		}
	}
	return nil
}

// MissingRequired refuses a new work item that leaves required fields empty,
// naming all of them at once. filled holds the custom fields given a value.
// Sub-tasks (level below zero) are quick steps of a parent and need none, and
// no work item needs a field that doesn't apply to its type.
func MissingRequired(items []LayoutItem, fields []Field, issueType uuid.UUID, level int, labels []string, filled map[uuid.UUID]bool) error {
	if level < 0 {
		return nil
	}
	var missing []string
	for _, it := range items {
		if !it.Required || it.Hidden {
			continue
		}
		if it.Key == "labels" {
			if len(labels) == 0 {
				missing = append(missing, "labels")
			}
			continue
		}
		id, err := uuid.Parse(it.Key)
		if err != nil || filled[id] {
			continue
		}
		if i := slices.IndexFunc(fields, func(f Field) bool { return f.ID == id }); i >= 0 && fields[i].AppliesTo(issueType) {
			missing = append(missing, strconv.Quote(fields[i].Name))
		}
	}
	switch len(missing) {
	case 0:
		return nil
	case 1:
		return apperr.InvalidError(missing[0] + " is required")
	}
	return apperr.InvalidError(strings.Join(missing[:len(missing)-1], ", ") + " and " + missing[len(missing)-1] + " are required")
}
