package issues

import (
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"app/shared/apperr"
)

// Value is one stored value of a custom field: exactly one of its fields is
// set. A multi-select holds one Value per chosen option.
type Value struct {
	Text   *string
	Number *float64
	Bool   *bool
	Date   *time.Time
	UserID *uuid.UUID
}

// StoredValue is a value on an issue.
type StoredValue struct {
	IssueID uuid.UUID
	FieldID uuid.UUID
	Type    string
	Value
}

// CollectValues arranges values by issue, as field id to a string, number,
// bool, date (YYYY-MM-DD), user id, option id, or list of option ids.
func CollectValues(stored []StoredValue) map[uuid.UUID]map[string]any {
	out := map[uuid.UUID]map[string]any{}
	for _, s := range stored {
		vals := out[s.IssueID]
		if vals == nil {
			vals = map[string]any{}
			out[s.IssueID] = vals
		}
		k := s.FieldID.String()
		var v any
		switch {
		case s.Text != nil:
			v = *s.Text
		case s.Number != nil:
			v = *s.Number
		case s.Bool != nil:
			v = *s.Bool
		case s.Date != nil:
			v = s.Date.Format(time.DateOnly)
		case s.UserID != nil:
			v = s.UserID.String()
		}
		if s.Type == "multi_select" {
			list, _ := vals[k].([]string)
			vals[k] = append(list, fmt.Sprint(v))
		} else {
			vals[k] = v
		}
	}
	return out
}

// option is the choice named by id or name.
func (f Field) option(ref string) (FieldOption, bool) {
	for _, o := range f.Options {
		if o.ID == ref || strings.EqualFold(o.Name, ref) {
			return o, true
		}
	}
	return FieldOption{}, false
}

// Parse reads the value given for a field; none means clearing it. Whether a
// named user may be chosen is for the caller to check.
func (f Field) Parse(raw json.RawMessage) ([]Value, error) {
	if string(raw) == "null" {
		return nil, nil
	}
	bad := func(want string) error { return apperr.InvalidError(f.Name + " must be " + want) }
	var v Value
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
		if f.Type == "url" && !isWebURL(s) {
			return nil, bad("an http(s) URL")
		}
		v.Text = &s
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
			if o, ok := f.option(strings.TrimSpace(s)); ok && o.Value != nil { // a scale label, like "M"
				return []Value{{Number: o.Value}}, nil
			}
			var err error
			if n, err = strconv.ParseFloat(strings.TrimSpace(s), 64); err != nil {
				return nil, bad("a number")
			}
		}
		if !validNumber(n) {
			return nil, bad("a number")
		}
		if len(f.Options) > 0 && !slices.ContainsFunc(f.Options, func(o FieldOption) bool { return o.Value != nil && *o.Value == n }) {
			names := make([]string, len(f.Options))
			for k, o := range f.Options {
				names[k] = o.Name
			}
			return nil, bad("one of " + strings.Join(names, ", "))
		}
		v.Number = &n
	case "checkbox":
		var b bool
		if json.Unmarshal(raw, &b) != nil {
			return nil, bad("true or false")
		}
		v.Bool = &b
	case "date":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("a date")
		}
		if s == "" {
			return nil, nil
		}
		d, err := ParseDate(&s, f.Name)
		if err != nil {
			return nil, err
		}
		v.Date = d
	case "user":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("a user id")
		}
		u, err := uuid.Parse(s)
		if err != nil {
			return nil, bad("a user id")
		}
		v.UserID = &u
	case "select":
		var s string
		if json.Unmarshal(raw, &s) != nil {
			return nil, bad("one of its options")
		}
		o, ok := f.option(s)
		if !ok {
			return nil, bad("one of its options")
		}
		v.Text = &o.ID
	case "multi_select":
		var list []string
		if json.Unmarshal(raw, &list) != nil {
			return nil, bad("a list of its options")
		}
		var out []Value
		seen := map[string]bool{}
		for _, s := range list {
			o, ok := f.option(s)
			if !ok {
				return nil, bad("a list of its options")
			}
			if !seen[o.ID] {
				seen[o.ID] = true
				out = append(out, Value{Text: &o.ID})
			}
		}
		return out, nil
	default:
		return nil, apperr.InvalidError(f.Name + " cannot be set here")
	}
	return []Value{v}, nil
}

func isWebURL(s string) bool {
	u, err := url.Parse(s)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

// Display renders a collected value for history.
func (f Field) Display(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case []string:
		out := make([]string, len(x))
		for i, s := range x {
			out[i] = f.optionName(s)
		}
		return strings.Join(out, ", ")
	case string:
		if f.Type == "select" {
			return f.optionName(x)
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

// DisplayValue renders a value about to be stored.
func (f Field) DisplayValue(v Value) string {
	switch {
	case v.Text != nil:
		return f.Display(*v.Text)
	case v.Number != nil:
		return f.Display(*v.Number)
	case v.Bool != nil:
		return f.Display(*v.Bool)
	case v.Date != nil:
		return v.Date.Format(time.DateOnly)
	case v.UserID != nil:
		return v.UserID.String()
	}
	return ""
}

func (f Field) optionName(id string) string {
	for _, o := range f.Options {
		if o.ID == id {
			return o.Name
		}
	}
	return id
}
