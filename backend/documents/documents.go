// Package documents keeps markdown pages in a space, optionally sorted into
// groups. They follow the space's access: viewers read, editors write.
package documents

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/identity"
	"app/issues"
	"app/platform/apperr"
	"app/platform/db"
	"app/platform/db/store"
	"app/spaces"
)

// ErrStale means the document changed since the caller read it.
var ErrStale = apperr.ConflictError("document changed since you read it; fetch it again")

const maxBody = 1 << 20 // 1 MiB of markdown

type Group struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Position float64   `json:"position"`
}

// Summary is a document without its body, for lists.
type Summary struct {
	ID        uuid.UUID      `json:"id"`
	GroupID   *uuid.UUID     `json:"group_id"`
	Title     string         `json:"title"`
	Position  float64        `json:"position"`
	UpdatedAt time.Time      `json:"updated_at"`
	UpdatedBy *spaces.Person `json:"updated_by"`
}

type Document struct {
	Summary
	Space     string         `json:"space"`
	Body      string         `json:"body"`
	Version   int32          `json:"version"`
	CreatedAt time.Time      `json:"created_at"`
	CreatedBy *spaces.Person `json:"created_by"`
}

type Tree struct {
	Groups    []Group   `json:"groups"`
	Documents []Summary `json:"documents"`
}

type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(*store.Queries) error) error {
	return db.InTenant(ctx, s.pool, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		return apperr.DBErr(fn(q))
	})
}

func person(id *uuid.UUID, name *string) *spaces.Person {
	if id == nil {
		return nil
	}
	p := &spaces.Person{ID: *id}
	if name != nil {
		p.DisplayName = *name
	}
	return p
}

// List returns a space's groups and documents, in order.
func (s *Service) List(ctx context.Context, m identity.Member, key string) (Tree, error) {
	out := Tree{Groups: []Group{}, Documents: []Summary{}}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		gs, err := q.ListDocGroups(ctx, a.ID)
		if err != nil {
			return err
		}
		for _, g := range gs {
			out.Groups = append(out.Groups, Group{g.ID, g.Name, g.Position})
		}
		ds, err := q.ListDocuments(ctx, a.ID)
		for _, d := range ds {
			out.Documents = append(out.Documents, Summary{d.ID, d.GroupID, d.Title, d.Position, d.UpdatedAt, person(d.UpdatedBy, d.UpdatedByName)})
		}
		return err
	})
	return out, err
}

func get(ctx context.Context, q *store.Queries, a spaces.Access, id uuid.UUID) (Document, error) {
	d, err := q.GetDocument(ctx, store.GetDocumentParams{ID: id, SpaceID: a.ID})
	if err != nil {
		return Document{}, err
	}
	return Document{
		Summary: Summary{d.ID, d.GroupID, d.Title, d.Position, d.UpdatedAt, person(d.UpdatedBy, d.UpdatedByName)},
		Space:   a.Key, Body: d.BodyMd, Version: d.Version, CreatedAt: d.CreatedAt, CreatedBy: person(d.CreatedBy, d.CreatedByName),
	}, nil
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string, id uuid.UUID) (Document, error) {
	var out Document
	err := s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = get(ctx, q, a, id)
		return err
	})
	return out, err
}

func checkTitle(t string) error {
	if utf8.RuneCountInString(t) > 255 {
		return apperr.InvalidError("title must be at most 255 characters")
	}
	return nil
}

func checkBody(b string) error {
	if len(b) > maxBody {
		return apperr.InvalidError("document is larger than 1 MiB")
	}
	return nil
}

type CreateInput struct {
	Title   string     `json:"title"`
	Body    string     `json:"body"`
	GroupID *uuid.UUID `json:"group_id"`
}

// Create adds a document at the end of the space and shows the Documents tab.
func (s *Service) Create(ctx context.Context, m identity.Member, key string, in CreateInput) (Document, error) {
	in.Title = strings.TrimSpace(in.Title)
	if err := checkTitle(in.Title); err != nil {
		return Document{}, err
	}
	if err := checkBody(in.Body); err != nil {
		return Document{}, err
	}
	var out Document
	err := s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		id, err := q.CreateDocument(ctx, store.CreateDocumentParams{SpaceID: a.ID, GroupID: in.GroupID, Title: in.Title, BodyMd: in.Body})
		if err != nil {
			return err
		}
		if err := q.SetDocumentsTab(ctx, store.SetDocumentsTabParams{ID: a.ID, DocumentsTab: true}); err != nil {
			return err
		}
		out, err = get(ctx, q, a, id)
		return err
	})
	return out, err
}

type UpdateInput struct {
	Version  *int32                `json:"version"`
	Title    issues.Opt[string]    `json:"title"`
	Body     issues.Opt[string]    `json:"body"`
	GroupID  issues.Opt[uuid.UUID] `json:"group_id"`
	Position issues.Opt[float64]   `json:"position"`
}

// Update changes the given fields. With version, it refuses if the document
// changed since; without, it applies to the latest.
func (s *Service) Update(ctx context.Context, m identity.Member, key string, id uuid.UUID, in UpdateInput) (Document, error) {
	var out Document
	err := s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		d, err := get(ctx, q, a, id)
		if err != nil {
			return err
		}
		if in.Version != nil && *in.Version != d.Version {
			return ErrStale
		}
		p := store.UpdateDocumentParams{ID: id, SpaceID: a.ID, Title: d.Title, BodyMd: d.Body, GroupID: d.GroupID, Position: d.Position, ExpectedVersion: d.Version}
		if in.Title.Set {
			p.Title = strings.TrimSpace(in.Title.V)
			if err := checkTitle(p.Title); err != nil {
				return err
			}
		}
		if in.Body.Set {
			p.BodyMd = in.Body.V
			if err := checkBody(p.BodyMd); err != nil {
				return err
			}
		}
		if in.GroupID.Set {
			p.GroupID = nil
			if !in.GroupID.Null {
				p.GroupID = &in.GroupID.V
			}
		}
		if in.Position.Set && !in.Position.Null {
			p.Position = in.Position.V
		}
		n, err := q.UpdateDocument(ctx, p)
		if err != nil {
			return err
		}
		if n == 0 {
			return ErrStale
		}
		out, err = get(ctx, q, a, id)
		return err
	})
	return out, err
}

func (s *Service) Delete(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		n, err := q.DeleteDocument(ctx, store.DeleteDocumentParams{ID: id, SpaceID: a.ID})
		if err == nil && n == 0 {
			err = apperr.ErrNotFound
		}
		return err
	})
}

func checkName(n string) (string, error) {
	n = strings.TrimSpace(n)
	if n == "" || utf8.RuneCountInString(n) > 100 {
		return n, apperr.InvalidError("group name must be 1-100 characters")
	}
	return n, nil
}

// CreateGroup adds a group at the end and shows the Documents tab.
func (s *Service) CreateGroup(ctx context.Context, m identity.Member, key, name string) (Group, error) {
	name, err := checkName(name)
	if err != nil {
		return Group{}, err
	}
	var out Group
	err = s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		g, err := q.CreateDocGroup(ctx, store.CreateDocGroupParams{SpaceID: a.ID, Name: name})
		if err != nil {
			return err
		}
		out = Group{g.ID, g.Name, g.Position}
		return q.SetDocumentsTab(ctx, store.SetDocumentsTabParams{ID: a.ID, DocumentsTab: true})
	})
	return out, err
}

type GroupInput struct {
	Name     *string  `json:"name"`
	Position *float64 `json:"position"`
}

func (s *Service) UpdateGroup(ctx context.Context, m identity.Member, key string, id uuid.UUID, in GroupInput) error {
	if in.Name != nil {
		n, err := checkName(*in.Name)
		if err != nil {
			return err
		}
		in.Name = &n
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		n, err := q.UpdateDocGroup(ctx, store.UpdateDocGroupParams{Name: in.Name, Position: in.Position, ID: id, SpaceID: a.ID})
		if err == nil && n == 0 {
			err = apperr.ErrNotFound
		}
		return err
	})
}

// DeleteGroup removes a group; its documents stay, ungrouped.
func (s *Service) DeleteGroup(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		n, err := q.DeleteDocGroup(ctx, store.DeleteDocGroupParams{ID: id, SpaceID: a.ID})
		if err == nil && n == 0 {
			err = apperr.ErrNotFound
		}
		return err
	})
}

// SetTab shows or hides the space's Documents tab. Documents are kept.
func (s *Service) SetTab(ctx context.Context, m identity.Member, key string, on bool) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		return q.SetDocumentsTab(ctx, store.SetDocumentsTabParams{ID: a.ID, DocumentsTab: on})
	})
}
