// Package live fans changes out to the pages watching them, so they refetch
// what changed instead of polling.
package live

import (
	"sync"

	"github.com/google/uuid"
)

// Change says that something on an issue changed. It names the issue only;
// whoever hears it reads the issue through the API, which checks access.
type Change struct {
	Org   uuid.UUID `json:"-"`
	Space uuid.UUID `json:"space"`
	Issue uuid.UUID `json:"issue"`
	Key   string    `json:"key"`
	Kind  string    `json:"kind"` // issue, comment or agent
}

// Hub hands each change to the subscribers of its organization.
type Hub struct {
	mu   sync.Mutex
	subs map[chan Change]uuid.UUID
}

func NewHub() *Hub { return &Hub{subs: map[chan Change]uuid.UUID{}} }

// Subscribe returns the organization's changes until cancel is called.
func (h *Hub) Subscribe(org uuid.UUID) (changes <-chan Change, cancel func()) {
	ch := make(chan Change, 64)
	h.mu.Lock()
	h.subs[ch] = org
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		delete(h.subs, ch)
		h.mu.Unlock()
	}
}

// Publish never blocks: a subscriber too slow to keep up misses changes.
func (h *Hub) Publish(c Change) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch, org := range h.subs {
		if org == c.Org {
			select {
			case ch <- c:
			default:
			}
		}
	}
}
