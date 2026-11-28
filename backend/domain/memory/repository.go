package memory

import (
	"context"

	"github.com/google/uuid"

	agents "app/domain/agents"
	documents "app/domain/documents"
	issues "app/domain/issues"
)

// Filter narrows what is recalled.
type Filter struct {
	Query string // full text; empty lists newest first
	// Space narrows to memory for the whole organization, for this space and
	// its issues, and one's own. Nil means everything visible.
	Space *uuid.UUID
	Scope Scope // optional
	Tier  Tier  // optional
	State State // Active when empty; List alone accepts Candidate
	Limit int
}

// Repository stores memories. Every read leaves out what the caller cannot
// see: memory of hidden spaces and issues, other people's own memory, and
// memory citing an issue or document the caller cannot see, or that was
// deleted. Only active memory is
// recalled, except when opened by id.
type Repository interface {
	// Get is one memory, or apperr.ErrNotFound.
	Get(ctx context.Context, id uuid.UUID) (Memory, error)
	// Open is the memories with these ids, in the order given; missing ones are left out.
	Open(ctx context.Context, ids []uuid.UUID) ([]Memory, error)
	// Search ranks active memory against f.Query: full text and trigram
	// matches, weighed by importance and recency. Hits are of MemoryHit type.
	Search(ctx context.Context, f Filter) ([]Hit, error)
	// List is active memory, newest first, matching f.Query if given.
	List(ctx context.Context, f Filter) ([]Memory, error)
	// Core is active core memory for f.Space, most important first.
	Core(ctx context.Context, f Filter) ([]Memory, error)
	// Duplicate finds active memory with the same content in the same place,
	// or apperr.ErrNotFound.
	Duplicate(ctx context.Context, m Memory) (uuid.UUID, error)
	// Similar is active memory in the same place as m whose title is like
	// its own, most alike first.
	Similar(ctx context.Context, m Memory) ([]Memory, error)
	// Create keeps m, in its state, with its sources, by the current user
	// and agent.
	Create(ctx context.Context, m Memory) (uuid.UUID, error)
	// Approve makes a candidate active, approved by the current user.
	Approve(ctx context.Context, id uuid.UUID) error
	// Save stores an edit of title, body, kind, tier and importance.
	Save(ctx context.Context, m Memory) error
	// Supersede retires a memory that a newer one replaces.
	Supersede(ctx context.Context, id uuid.UUID) error
	// Delete removes a memory and its sources for good.
	Delete(ctx context.Context, id uuid.UUID) error
}

// Issues is what memory needs of the issues context: finding issues by key
// and the comments a memory cites.
type Issues interface {
	issues.Finder
	issues.CommentFinder
}

// Runs is what memory needs of the agents context: the runs a memory cites.
type Runs interface {
	agents.Finder
}

// Documents is what memory needs of the documents context: searching them
// for recall and finding the ones a memory cites.
type Documents interface {
	documents.Finder
}
