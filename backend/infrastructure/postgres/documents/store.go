// Package documents stores documents.
package documents

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	application "app/application/documents"
	documents "app/domain/documents"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	spacespg "app/infrastructure/postgres/spaces"
	"app/infrastructure/postgres/store"
)

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(application.Tx) error) error {
	return db.InTenantAs(ctx, s.pool, m.OrgID, m.UserID, m.Agent, func(_ pgx.Tx, q *store.Queries) error {
		return db.MapError(fn(tx{q}))
	})
}

type tx struct{ q *store.Queries }

func (t tx) Spaces() spaces.Finder           { return spacespg.NewRepository(t.q) }
func (t tx) Documents() documents.Repository { return repository(t) }

type repository struct{ q *store.Queries }

func (r repository) Groups(ctx context.Context, space uuid.UUID) ([]documents.Group, error) {
	rows, err := r.q.ListDocGroups(ctx, space)
	var out []documents.Group
	for _, g := range rows {
		out = append(out, documents.Group{ID: g.ID, Name: g.Name, Position: g.Position})
	}
	return out, err
}

func (r repository) Documents(ctx context.Context, space uuid.UUID) ([]documents.Summary, error) {
	rows, err := r.q.ListDocuments(ctx, space)
	var out []documents.Summary
	for _, d := range rows {
		out = append(out, documents.Summary{ID: d.ID, GroupID: d.GroupID, Title: d.Title, Position: d.Position,
			UpdatedAt: d.UpdatedAt, UpdatedBy: spaces.PersonOf(d.UpdatedBy, d.UpdatedByName)})
	}
	return out, err
}

func (r repository) Document(ctx context.Context, space, id uuid.UUID) (documents.Document, error) {
	d, err := r.q.GetDocument(ctx, store.GetDocumentParams{ID: id, SpaceID: space})
	if err != nil {
		return documents.Document{}, db.NotFound(err)
	}
	return documents.Document{
		Summary: documents.Summary{ID: d.ID, GroupID: d.GroupID, Title: d.Title, Position: d.Position,
			UpdatedAt: d.UpdatedAt, UpdatedBy: spaces.PersonOf(d.UpdatedBy, d.UpdatedByName)},
		Body: d.BodyMd, Version: d.Version, CreatedAt: d.CreatedAt, CreatedBy: spaces.PersonOf(d.CreatedBy, d.CreatedByName),
	}, nil
}

func (r repository) Create(ctx context.Context, space uuid.UUID, d documents.Draft) (uuid.UUID, error) {
	return r.q.CreateDocument(ctx, store.CreateDocumentParams{SpaceID: space, GroupID: d.GroupID, Title: d.Title, BodyMd: d.Body})
}

func (r repository) Save(ctx context.Context, space uuid.UUID, d documents.Document) (bool, error) {
	n, err := r.q.UpdateDocument(ctx, store.UpdateDocumentParams{ID: d.ID, SpaceID: space, Title: d.Title, BodyMd: d.Body,
		GroupID: d.GroupID, Position: d.Position, ExpectedVersion: d.Version})
	return n > 0, err
}

func (r repository) Delete(ctx context.Context, space, id uuid.UUID) (bool, error) {
	n, err := r.q.DeleteDocument(ctx, store.DeleteDocumentParams{ID: id, SpaceID: space})
	return n > 0, err
}

func (r repository) CreateGroup(ctx context.Context, space uuid.UUID, name string) (documents.Group, error) {
	g, err := r.q.CreateDocGroup(ctx, store.CreateDocGroupParams{SpaceID: space, Name: name})
	return documents.Group{ID: g.ID, Name: g.Name, Position: g.Position}, err
}

func (r repository) UpdateGroup(ctx context.Context, space, id uuid.UUID, c documents.GroupChanges) (bool, error) {
	n, err := r.q.UpdateDocGroup(ctx, store.UpdateDocGroupParams{Name: c.Name, Position: c.Position, ID: id, SpaceID: space})
	return n > 0, err
}

func (r repository) DeleteGroup(ctx context.Context, space, id uuid.UUID) (bool, error) {
	n, err := r.q.DeleteDocGroup(ctx, store.DeleteDocGroupParams{ID: id, SpaceID: space})
	return n > 0, err
}

func (r repository) SetTab(ctx context.Context, space uuid.UUID, on bool) error {
	return r.q.SetDocumentsTab(ctx, store.SetDocumentsTabParams{ID: space, DocumentsTab: on})
}

// NewFinder finds documents across visible spaces for other contexts.
func NewFinder(q *store.Queries) documents.Finder { return finder{q} }

type finder struct{ q *store.Queries }

func (f finder) FindDocument(ctx context.Context, id uuid.UUID) (documents.Found, error) {
	d, err := f.q.FindDocument(ctx, id)
	if err != nil {
		return documents.Found{}, db.NotFound(err)
	}
	return documents.Found{ID: d.ID, Space: d.SpaceKey, Title: d.Title, UpdatedAt: d.UpdatedAt,
		UpdatedBy: spaces.PersonOf(d.UpdatedBy, d.UpdatedByName)}, nil
}

func (f finder) SearchDocuments(ctx context.Context, query string, space *uuid.UUID, limit int) ([]documents.Found, error) {
	rows, err := f.q.SearchDocuments(ctx, store.SearchDocumentsParams{Query: query, Space: space, Lim: int32(limit)})
	out := make([]documents.Found, 0, len(rows))
	for _, d := range rows {
		out = append(out, documents.Found{ID: d.ID, Space: d.SpaceKey, Title: d.Title, Excerpt: d.Excerpt,
			UpdatedAt: d.UpdatedAt, UpdatedBy: spaces.PersonOf(d.UpdatedBy, d.UpdatedByName)})
	}
	return out, err
}
