package issues

import (
	"time"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

// Change is one field of an issue going from one value to another, as history
// records it.
type Change struct{ Field, FromID, From, ToID, To string }

// ChangeList collects the changes of one edit.
type ChangeList []Change

// Add records the change, unless nothing differs.
func (l *ChangeList) Add(field, fromID, from, toID, to string) {
	if fromID != toID || from != to {
		*l = append(*l, Change{field, fromID, from, toID, to})
	}
}

// IDString is the id as history stores it, empty when there is none.
func IDString(id *uuid.UUID) string {
	if id == nil {
		return ""
	}
	return id.String()
}

// Event is published, through the outbox, when something happens to an issue.
type Event struct {
	SpaceID uuid.UUID
	IssueID uuid.UUID
	Type    string
	Payload map[string]any
}

type HistoryItem struct {
	Field  string `json:"field"`
	From   string `json:"from,omitempty"`
	To     string `json:"to,omitempty"`
	FromID string `json:"from_id,omitempty"`
	ToID   string `json:"to_id,omitempty"`
}

type HistoryEntry struct {
	At      time.Time      `json:"at"`
	Actor   *spaces.Person `json:"actor"`
	Agent   string         `json:"agent,omitempty"` // the actor's coding agent that made the edit
	Changes []HistoryItem  `json:"changes"`
}

// HistoryRow is one change as stored, grouped by the edit that made it.
type HistoryRow struct {
	Group uuid.UUID
	At    time.Time
	Actor *spaces.Person
	Agent string
	HistoryItem
}

// History groups rows, which arrive edit by edit, into entries.
func History(rows []HistoryRow) []HistoryEntry {
	out := []HistoryEntry{}
	var last uuid.UUID
	for _, r := range rows {
		if r.Group != last || len(out) == 0 {
			out = append(out, HistoryEntry{At: r.At, Actor: r.Actor, Agent: r.Agent})
			last = r.Group
		}
		e := &out[len(out)-1]
		e.Changes = append(e.Changes, r.HistoryItem)
	}
	return out
}
