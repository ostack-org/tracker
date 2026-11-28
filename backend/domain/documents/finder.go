package documents

import (
	"context"
	"time"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
)

// Found is a document found across spaces, without its body: enough to cite
// it and decide whether to read it.
type Found struct {
	ID        uuid.UUID      `json:"id"`
	Space     string         `json:"space"` // key
	Title     string         `json:"title"`
	Excerpt   string         `json:"excerpt,omitempty"` // around what matched
	UpdatedAt time.Time      `json:"updated_at"`
	UpdatedBy *spaces.Person `json:"updated_by"`
}

// Finder finds documents in every space the reader can see, for contexts
// that recall or cite them.
type Finder interface {
	// FindDocument is one visible document, or apperr.ErrNotFound.
	FindDocument(ctx context.Context, id uuid.UUID) (Found, error)
	// SearchDocuments ranks visible documents against a full-text query,
	// in one space if given, best first, each with an excerpt.
	SearchDocuments(ctx context.Context, query string, space *uuid.UUID, limit int) ([]Found, error)
}
