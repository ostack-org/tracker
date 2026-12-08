package issues

import (
	"encoding/json"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"app/shared/apperr"
	"app/shared/uuid"
)

// Custom fields. As with the rest of the configuration, rows without a space
// are the organization's template and belong to org admins; a space adds its
// own on top.

// FieldTypes are the custom field types the API accepts.
var FieldTypes = []string{"text", "number", "date", "checkbox", "select", "multi_select", "user", "url"}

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
	IssueTypes  []uuid.UUID   `json:"issue_types"` // the work item types it applies to; empty for all
}

type FieldInput struct {
	Space       string         `json:"space"`
	Name        *string        `json:"name"`
	Type        string         `json:"type"`
	Description *string        `json:"description"`
	Options     *[]FieldOption `json:"options"`     // the full list; keep ids to keep values
	IssueTypes  *[]string      `json:"issue_types"` // type ids or names; empty for all types
}

// FieldChanges are what an update gives; nil leaves a part as it is.
type FieldChanges struct {
	Name, Description *string
	Options           []FieldOption
	IssueTypes        *[]uuid.UUID // an empty list opens the field to all types
}

var colorRE = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)

// CleanOptions checks a field's choices. Select fields pick among named
// options; a number field with options is a scale (story points 1, 2, 3, 5,
// or T-shirt sizes that stand for numbers), and its values must be on it.
// An empty list on a number field makes it free-form again.
func CleanOptions(typ string, in []FieldOption) ([]FieldOption, error) {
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
			if !validNumber(*o.Value) {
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
	return out, nil
}

// AppliesTo reports whether work items of a type take the field. Values a
// field holds on other types are kept but neither read nor written.
func (f Field) AppliesTo(issueType uuid.UUID) bool {
	return len(f.IssueTypes) == 0 || slices.Contains(f.IssueTypes, issueType)
}

// CheckApplies refuses a value on a work item type the field doesn't apply to.
func (f Field) CheckApplies(t ConfigType) error {
	if f.AppliesTo(t.ID) {
		return nil
	}
	return apperr.InvalidError(strconv.Quote(f.Name) + " doesn't apply to " + t.Name + " work items")
}

// CleanIssueTypes reads the work item types a field is limited to, by id or
// name, from those it may choose: the template's, plus its space's own for a
// space field. None means all types.
func CleanIssueTypes(refs []string, types []ConfigType) ([]uuid.UUID, error) {
	var out []uuid.UUID
	for _, ref := range refs {
		i := slices.IndexFunc(types, func(t ConfigType) bool { return t.ID.String() == ref || strings.EqualFold(t.Name, ref) })
		if i < 0 {
			return nil, apperr.InvalidError("unknown work item type " + strconv.Quote(ref))
		}
		if !slices.Contains(out, types[i].ID) {
			out = append(out, types[i].ID)
		}
	}
	return out, nil
}

func validNumber(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 1e12
}

// FindField is the field named by id or name.
func FindField(fields []Field, ref string) (Field, bool) {
	i := slices.IndexFunc(fields, func(f Field) bool { return f.ID.String() == ref || strings.EqualFold(f.Name, ref) })
	if i < 0 {
		return Field{}, false
	}
	return fields[i], true
}

// UnmarshalOptions reads stored options; unreadable ones count as none.
func UnmarshalOptions(raw []byte) []FieldOption {
	out := []FieldOption{}
	_ = json.Unmarshal(raw, &out)
	return out
}
