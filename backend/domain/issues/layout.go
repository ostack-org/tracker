package issues

import "slices"

// LayoutKeys are the built-in fields a layout can order or hide. Title,
// description, status and assignee are always shown.
var LayoutKeys = []string{"priority", "parent", "labels", "start_date", "due_date", "reporter"}

type LayoutItem struct {
	Key    string `json:"key"` // a LayoutKeys entry or a custom field id
	Hidden bool   `json:"hidden"`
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
