package boards

import (
	"time"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

type Card struct {
	ID             uuid.UUID      `json:"id"`
	Key            string         `json:"key"`
	Title          string         `json:"title"`
	Type           string         `json:"type"`
	HierarchyLevel int32          `json:"hierarchy_level"`
	Status         Status         `json:"status"`
	ColumnID       *uuid.UUID     `json:"column_id"` // nil when the status is unmapped
	Priority       *string        `json:"priority"`
	PriorityColor  *string        `json:"priority_color"`
	Assignee       *spaces.Person `json:"assignee"`
	Parent         *ParentRef     `json:"parent"`
	SprintID       *uuid.UUID     `json:"sprint_id"`
	StartDate      *string        `json:"start_date"`
	DueDate        *string        `json:"due_date"`
	Rank           string         `json:"rank"`
	Version        int32          `json:"version"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	ResolvedAt     *time.Time     `json:"resolved_at"`
	Labels         []string       `json:"labels,omitempty"`
	Fields         map[string]any `json:"fields,omitempty"` // custom field values
}

type ParentRef struct {
	Key   string `json:"key"`
	Title string `json:"title"`
}

type Cards struct {
	Cards     []Card  `json:"cards"`
	Sprint    *Sprint `json:"sprint,omitempty"` // scrum boards: the sprint shown
	Truncated bool    `json:"truncated"`
}

// PlaceInColumns says which column shows each card.
func PlaceInColumns(cards []Card, columns []Column) {
	where := map[uuid.UUID]uuid.UUID{}
	for _, c := range columns {
		for _, s := range c.Statuses {
			where[s.ID] = c.ID
		}
	}
	for i := range cards {
		if col, ok := where[cards[i].Status.ID]; ok {
			cards[i].ColumnID = &col
		}
	}
}

type MoveCard struct {
	Issue  string     `json:"issue"`
	Column *uuid.UUID `json:"column"` // transitions the issue when its status is in another column
	Before string     `json:"before"` // issue key to rank above
	After  string     `json:"after"`  // issue key to rank below
}
