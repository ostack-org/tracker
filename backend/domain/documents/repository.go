package documents

import (
	"context"

	"github.com/google/uuid"
)

// Repository stores the documents and groups of spaces. Methods that report a
// bool say whether the space held what was named.
type Repository interface {
	Groups(ctx context.Context, space uuid.UUID) ([]Group, error)
	Documents(ctx context.Context, space uuid.UUID) ([]Summary, error)
	// Document returns one document, or apperr.ErrNotFound. Its Space is left empty.
	Document(ctx context.Context, space, id uuid.UUID) (Document, error)
	Create(ctx context.Context, space uuid.UUID, draft Draft) (uuid.UUID, error)
	// Save writes the document if it is still at its Version.
	Save(ctx context.Context, space uuid.UUID, document Document) (bool, error)
	Delete(ctx context.Context, space, id uuid.UUID) (bool, error)

	CreateGroup(ctx context.Context, space uuid.UUID, name string) (Group, error)
	UpdateGroup(ctx context.Context, space, id uuid.UUID, changes GroupChanges) (bool, error)
	DeleteGroup(ctx context.Context, space, id uuid.UUID) (bool, error)

	// SetTab shows or hides the space's Documents tab.
	SetTab(ctx context.Context, space uuid.UUID, on bool) error
}
