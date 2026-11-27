package issues

import (
	"strings"

	"github.com/google/uuid"

	"app/shared/apperr"
)

// Issue configuration: types, statuses, priorities and resolutions. Rows
// without a space apply everywhere and belong to org admins; a space's own
// rows belong to its administrators.

type ConfigType struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	Description    *string   `json:"description"`
	HierarchyLevel int32     `json:"hierarchy_level"`
	Space          bool      `json:"space_specific"`
}

type ConfigStatus struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	Category    string    `json:"category"`
	Space       bool      `json:"space_specific"`
}

type ConfigPriority struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Color     *string   `json:"color"`
	SortOrder int32     `json:"sort_order"`
	Space     bool      `json:"space_specific"`
}

type ConfigResolution struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
}

type Config struct {
	Types       []ConfigType       `json:"issue_types"`
	Statuses    []ConfigStatus     `json:"statuses"`
	Priorities  []ConfigPriority   `json:"priorities"`
	Resolutions []ConfigResolution `json:"resolutions"`
	Fields      []Field            `json:"fields"`
}

type TypeInput struct {
	Space          string  `json:"space"` // key; empty for organization-wide
	Name           *string `json:"name"`
	Description    *string `json:"description"`
	HierarchyLevel *int32  `json:"hierarchy_level"` // -1 sub-task, 0 standard, 1 epic, 2+ above
}

type PriorityInput struct {
	Space     string  `json:"space"`
	Name      *string `json:"name"`
	Color     *string `json:"color"` // #RRGGBB
	SortOrder *int32  `json:"sort_order"`
}

// Check checks the priority and returns its cleaned name, which is nil when
// not given and not required.
func (in PriorityInput) Check(required bool) (*string, error) {
	if in.Color != nil && !colorRE.MatchString(*in.Color) {
		return nil, apperr.InvalidError("color must be #RRGGBB")
	}
	return CleanName(in.Name, required)
}

type StatusInput struct {
	Space       string  `json:"space"`
	Name        *string `json:"name"`
	Category    *string `json:"category"` // todo, in_progress or done
	Description *string `json:"description"`
}

func CheckCategory(c *string) error {
	if c != nil && *c != "todo" && *c != "in_progress" && *c != "done" {
		return apperr.InvalidError("category must be todo, in_progress or done")
	}
	return nil
}

// CleanName checks the name of a piece of configuration.
func CleanName(n *string, required bool) (*string, error) {
	if n == nil {
		if required {
			return nil, apperr.InvalidError("name is required")
		}
		return nil, nil
	}
	t := strings.TrimSpace(*n)
	if t == "" || len([]rune(t)) > 60 {
		return nil, apperr.InvalidError("name must be 1-60 characters")
	}
	return &t, nil
}
