package memory

import (
	"strings"
	"unicode/utf8"

	documents "app/domain/documents"
)

// Budgets keep what memory adds to an agent's context small, however much
// the team has remembered.
const (
	CoreBudget   = 1200 // tokens of core memory in every session
	SearchLimit  = 5    // hits per search
	SearchBudget = 800  // tokens of hits per search
	OpenBudget   = 1500 // default tokens of memories opened at once
	OpenMax      = 4000
	snippetChars = 240
)

// HitType says what search found: a memory, or a document kept in a space.
// Documents are searched where they live and never copied into memory.
type HitType string

const (
	MemoryHit   HitType = "memory"
	DocumentHit HitType = "document"
)

// Hit is what search shows of a memory or a document: enough to decide
// whether to open it. A memory's fields are inline; a document's are under
// "document".
type Hit struct {
	Type HitType `json:"type"`
	*Memory
	Document *documents.Found `json:"document,omitempty"`
	Snippet  string           `json:"snippet"`
	Score    float64          `json:"score"`
}

func (h Hit) title() string {
	if h.Document != nil {
		return h.Document.Title
	}
	return h.Memory.Title
}

// Fuse merges ranked memories and documents by reciprocal rank fusion: each
// list's order counts, not its scores, which are not comparable. At the same
// rank the memory comes first, since the team chose to keep it.
func Fuse(mems []Hit, docs []documents.Found) []Hit {
	const k = 60
	out := make([]Hit, 0, len(mems)+len(docs))
	for i := range max(len(mems), len(docs)) {
		score := 1 / float64(k+i+1)
		if i < len(mems) {
			h := mems[i]
			h.Score = score
			out = append(out, h)
		}
		if i < len(docs) {
			out = append(out, Hit{Type: DocumentHit, Document: &docs[i], Score: score})
		}
	}
	return out
}

// Hits trims ranked search results to the search budget: at most limit hits
// (SearchLimit at most), each with a short snippet, within SearchBudget tokens.
func Hits(ranked []Hit, limit int) []Hit {
	if limit <= 0 || limit > SearchLimit {
		limit = SearchLimit
	}
	out, used := []Hit{}, 0
	for _, h := range ranked {
		if len(out) == limit {
			break
		}
		if h.Document != nil {
			d := *h.Document
			h.Snippet, d.Excerpt = snippet(d.Excerpt, snippetChars), ""
			h.Document = &d
		} else {
			m := *h.Memory
			h.Snippet, m.Body = snippet(m.Body, snippetChars), ""
			h.Memory = &m
		}
		cost := Tokens(h.title()) + Tokens(h.Snippet) + 12 // id, kind, source, date
		if used+cost > SearchBudget {
			break
		}
		used += cost
		out = append(out, h)
	}
	return out
}

func snippet(s string, n int) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)[:n]
	if i := strings.LastIndexByte(string(r), ' '); i > n/2 {
		return string(r)[:i] + "…"
	}
	return string(r) + "…"
}

// Pack is core memory as it starts a session.
type Pack struct {
	Memories []Memory `json:"memories"`
	Tokens   int      `json:"tokens"`
	Budget   int      `json:"budget"`
	Left     int      `json:"left_out"` // core memories that did not fit
}

// CorePack fills the core budget with the given core memories, most
// important first. Those that don't fit are left out, not cut.
func CorePack(core []Memory) Pack {
	p := Pack{Memories: []Memory{}, Budget: CoreBudget}
	for _, m := range core {
		if p.Tokens+m.Tokens > CoreBudget {
			p.Left++
			continue
		}
		p.Tokens += m.Tokens
		p.Memories = append(p.Memories, m)
	}
	return p
}

// Opened fits memories into a token budget for memory_get: whole memories
// while they fit, then the next one cut short. The rest stay unopened.
func Opened(mems []Memory, budget int) (out []Memory, left int) {
	if budget <= 0 {
		budget = OpenBudget
	}
	budget = min(budget, OpenMax)
	used := 0
	for i, m := range mems {
		if used+m.Tokens <= budget {
			used += m.Tokens
			out = append(out, m)
			continue
		}
		if room := budget - used - Tokens(m.Title); room > 50 && len(out) == i {
			m.Body = snippet(m.Body, room*4)
			out = append(out, m)
			used = budget
			continue
		}
		left = len(mems) - len(out)
		break
	}
	return out, left
}
