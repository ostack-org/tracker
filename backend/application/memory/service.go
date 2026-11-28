// Package memory holds the use cases of team memory: people and their coding
// agents remember, recall, edit and forget. Each runs in one tenant
// transaction, where row-level security hides what the member cannot see.
package memory

import (
	"context"
	"errors"

	"github.com/google/uuid"

	identity "app/domain/identity"
	issues "app/domain/issues"
	domain "app/domain/memory"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Tx is what a use case works with inside one transaction.
type Tx interface {
	Memories() domain.Repository
	Issues() domain.Issues
	Documents() domain.Documents
	Runs() domain.Runs
	Spaces() spaces.Finder
}

// Store runs a function in a transaction scoped to the member's organization
// and user.
type Store interface {
	InTenant(ctx context.Context, m identity.Member, fn func(Tx) error) error
}

type Service struct{ store Store }

func New(store Store) *Service { return &Service{store: store} }

// Query is what a member asks of memory.
type Query struct {
	Text  string
	Space string // key; empty for everything visible
	Scope string
	Tier  string
	State string // candidate lists memory waiting for approval
	Limit int
}

func (q Query) filter(ctx context.Context, t Tx, m identity.Member) (domain.Filter, error) {
	f := domain.Filter{Query: q.Text, Scope: domain.Scope(q.Scope), Limit: q.Limit}
	switch domain.State(q.State) {
	case "", domain.Active:
	case domain.Candidate:
		f.State = domain.Candidate
	default:
		return f, apperr.InvalidError("state must be active or candidate")
	}
	if q.Tier != "" {
		tier, err := domain.ParseTier(q.Tier)
		if err != nil {
			return f, err
		}
		f.Tier = tier
	}
	if q.Space != "" {
		a, err := spaces.Check(ctx, t.Spaces(), m, q.Space, spaces.View, false)
		if err != nil {
			return f, err
		}
		f.Space = &a.ID
	}
	return f, nil
}

// Search recalls memories and documents for q.Text within the search budget.
// Documents are space content, so a search narrowed to another scope or a
// tier leaves them out.
func (s *Service) Search(ctx context.Context, m identity.Member, q Query) ([]domain.Hit, error) {
	var out []domain.Hit
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		f, err := q.filter(ctx, t, m)
		if err != nil {
			return err
		}
		f.Limit = domain.SearchLimit * 4 // ranked candidates; Hits trims them
		hits, err := t.Memories().Search(ctx, f)
		if err != nil {
			return err
		}
		if (f.Scope == "" || f.Scope == domain.SpaceScope) && f.Tier == "" {
			docs, err := t.Documents().SearchDocuments(ctx, f.Query, f.Space, f.Limit)
			if err != nil {
				return err
			}
			hits = domain.Fuse(hits, docs)
		}
		out = domain.Hits(hits, q.Limit)
		return nil
	})
	return out, err
}

// List is memory to browse and manage, newest first, each saying whether the
// member may change it.
func (s *Service) List(ctx context.Context, m identity.Member, q Query) ([]domain.Memory, error) {
	out := []domain.Memory{}
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		f, err := q.filter(ctx, t, m)
		if err != nil {
			return err
		}
		if f.Limit <= 0 || f.Limit > 200 {
			f.Limit = 200
		}
		mems, err := t.Memories().List(ctx, f)
		if err != nil {
			return err
		}
		pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
		for _, mem := range mems {
			mem.CanEdit, mem.CanApprove = allowed(m, mem, pl.of(mem))
			out = append(out, mem)
		}
		return nil
	})
	return out, err
}

// Core is the core memory a session in the space (or anywhere, without one)
// starts with, within the core budget.
func (s *Service) Core(ctx context.Context, m identity.Member, space string) (domain.Pack, error) {
	var out domain.Pack
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		f, err := Query{Space: space}.filter(ctx, t, m)
		if err != nil {
			return err
		}
		core, err := t.Memories().Core(ctx, f)
		if err != nil {
			return err
		}
		out = domain.CorePack(core)
		return nil
	})
	return out, err
}

// Open reads memories by id within a token budget, and says how many did not fit.
func (s *Service) Open(ctx context.Context, m identity.Member, ids []uuid.UUID, budget int) ([]domain.Memory, int, error) {
	if len(ids) == 0 || len(ids) > 20 {
		return nil, 0, apperr.InvalidError("open 1 to 20 memories at a time")
	}
	var out []domain.Memory
	var left int
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		mems, err := t.Memories().Open(ctx, ids)
		if err != nil {
			return err
		}
		out, left = domain.Opened(mems, budget)
		return nil
	})
	if out == nil {
		out = []domain.Memory{}
	}
	return out, left, err
}

// Kept is what remembering did: the memory, whether it is new (not a
// duplicate kept before), and active memories it may contradict.
type Kept struct {
	Memory    domain.Memory   `json:"memory"`
	Fresh     bool            `json:"-"`
	Conflicts []domain.Memory `json:"conflicts"`
}

// Remember keeps a memory. The same content in the same place is kept once:
// remembering it again returns the existing one. A memory that supersedes
// another takes its place and retires it; one that may contradict others
// says so, for the caller to decide.
func (s *Service) Remember(ctx context.Context, m identity.Member, in domain.Input) (Kept, error) {
	d, err := domain.NewDraft(m, in)
	if err != nil {
		return Kept{}, err
	}
	return s.keep(ctx, m, d)
}

// Propose keeps a memory drawn from content nobody vouched for, such as
// lessons an agent drew from what it read, as a candidate a person approves before it is
// recalled.
func (s *Service) Propose(ctx context.Context, m identity.Member, in domain.Input) (Kept, error) {
	d, err := domain.NewProposal(m, in)
	if err != nil {
		return Kept{}, err
	}
	return s.keep(ctx, m, d)
}

func (s *Service) keep(ctx context.Context, m identity.Member, d domain.Draft) (Kept, error) {
	var id uuid.UUID
	out := Kept{Conflicts: []domain.Memory{}}
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
		if d.Supersedes != nil {
			old, err := t.Memories().Get(ctx, *d.Supersedes)
			if err != nil {
				return err
			}
			if old.State != domain.Active {
				return apperr.ConflictError("that memory is not active")
			}
			if !domain.CanChange(m, old, pl.of(old)) {
				return apperr.ErrForbidden
			}
			// The newer truth lives where the old one did.
			d.Scope, d.SpaceKey, d.IssueKey = old.Scope, old.Space, old.Issue
		}
		mem := domain.Memory{Scope: d.Scope, Tier: d.Tier, Kind: d.Kind, Title: d.Title, Body: d.Body,
			Tokens: domain.Tokens(d.Title) + domain.Tokens(d.Body), Importance: d.Importance, Trust: d.Trust,
			State: d.State, Supersedes: d.Supersedes, Space: d.SpaceKey, Issue: d.IssueKey}
		var level spaces.Level
		switch d.Scope {
		case domain.SpaceScope:
			a, err := spaces.Check(ctx, t.Spaces(), m, d.SpaceKey, spaces.Edit, true)
			if err != nil {
				return err
			}
			mem.SpaceID, level = &a.ID, a.Level
		case domain.IssueScope:
			rec, a, err := issues.Open(ctx, t.Issues(), t.Spaces(), m, d.IssueKey, spaces.Edit, true)
			if err != nil {
				return err
			}
			mem.SpaceID, mem.IssueID, mem.Issue, mem.Space, level = &a.ID, &rec.ID, rec.Key, a.Key, a.Level
		}
		if err := domain.CanAdd(m, domain.Place{Scope: d.Scope, Level: level}, d.Tier); err != nil {
			return err
		}
		sources, err := cite(ctx, t, d)
		if err != nil {
			return err
		}
		mem.Sources = sources
		if dup, err := t.Memories().Duplicate(ctx, mem); err == nil {
			id = dup
			return nil
		} else if !errors.Is(err, apperr.ErrNotFound) {
			return err
		}
		out.Fresh = true
		if d.Supersedes != nil {
			if err := t.Memories().Supersede(ctx, *d.Supersedes); err != nil {
				return err
			}
		} else if d.State == domain.Active {
			similar, err := t.Memories().Similar(ctx, mem)
			if err != nil {
				return err
			}
			out.Conflicts = domain.Conflicts(mem, similar)
		}
		id, err = t.Memories().Create(ctx, mem)
		return err
	})
	if err != nil {
		return Kept{}, err
	}
	out.Memory, err = s.Get(ctx, m, id)
	return out, err
}

// cite resolves what a draft cites to sources the member can see. A comment
// or run is cited with its issue's key.
func cite(ctx context.Context, t Tx, d domain.Draft) ([]domain.Source, error) {
	var out []domain.Source
	for _, key := range d.Sources {
		rec, err := issues.Find(ctx, t.Issues(), key)
		if errors.Is(err, apperr.ErrNotFound) {
			return nil, apperr.InvalidError("source " + key + " is not an issue you can see")
		} else if err != nil {
			return nil, err
		}
		out = append(out, domain.Source{Type: domain.IssueSource, Ref: rec.Key, ID: &rec.ID})
	}
	for _, c := range d.Records {
		id := c.ID
		var issue uuid.UUID
		var err error
		switch c.Type {
		case domain.DocumentSource:
			doc, err := t.Documents().FindDocument(ctx, id)
			if errors.Is(err, apperr.ErrNotFound) {
				return nil, apperr.InvalidError("source doc:" + id.String() + " is not a document you can see")
			} else if err != nil {
				return nil, err
			}
			out = append(out, domain.Source{Type: domain.DocumentSource, ID: &id, Space: doc.Space, Title: doc.Title})
			continue
		case domain.CommentSource:
			var a issues.Authored
			a, err = t.Issues().Comment(ctx, id)
			issue = a.IssueID
		case domain.RunSource:
			issue, err = t.Runs().RunIssue(ctx, id)
		}
		name := map[domain.SourceType]string{domain.CommentSource: "comment", domain.RunSource: "run"}[c.Type]
		if errors.Is(err, apperr.ErrNotFound) {
			return nil, apperr.InvalidError("source " + name + ":" + id.String() + " is not a " + name + " you can see")
		} else if err != nil {
			return nil, err
		}
		rec, err := t.Issues().Record(ctx, issue)
		if err != nil {
			return nil, err
		}
		out = append(out, domain.Source{Type: c.Type, Ref: rec.Key, ID: &id})
	}
	if len(out) == 0 {
		out = []domain.Source{{Type: domain.ManualSource}}
	}
	return out, nil
}

// Approve lets a candidate memory be recalled. Only a person who could keep
// it in its place may.
func (s *Service) Approve(ctx context.Context, m identity.Member, id uuid.UUID) (domain.Memory, error) {
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		mem, err := t.Memories().Get(ctx, id)
		if err != nil {
			return err
		}
		pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
		if err := domain.CanApprove(m, mem, pl.of(mem)); err != nil {
			return err
		}
		return t.Memories().Approve(ctx, id)
	})
	if err != nil {
		return domain.Memory{}, err
	}
	return s.Get(ctx, m, id)
}

// Get is one memory, saying whether the member may change it.
func (s *Service) Get(ctx context.Context, m identity.Member, id uuid.UUID) (domain.Memory, error) {
	var out domain.Memory
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		mem, err := t.Memories().Get(ctx, id)
		if err != nil {
			return err
		}
		pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
		mem.CanEdit, mem.CanApprove = allowed(m, mem, pl.of(mem))
		out = mem
		return nil
	})
	return out, err
}

// Update edits a memory the member may change.
func (s *Service) Update(ctx context.Context, m identity.Member, id uuid.UUID, ch domain.Change) (domain.Memory, error) {
	err := s.store.InTenant(ctx, m, func(t Tx) error {
		mem, err := s.changeable(ctx, t, m, id)
		if err != nil {
			return err
		}
		next, err := ch.Apply(m, mem)
		if err != nil {
			return err
		}
		if next.Tier == domain.Core && mem.Tier != domain.Core {
			pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
			if err := domain.CanAdd(m, pl.of(mem), domain.Core); err != nil {
				return err
			}
		}
		return t.Memories().Save(ctx, next)
	})
	if err != nil {
		return domain.Memory{}, err
	}
	return s.Get(ctx, m, id)
}

// Forget deletes a memory the member may change, with its content.
func (s *Service) Forget(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.store.InTenant(ctx, m, func(t Tx) error {
		mem, err := t.Memories().Get(ctx, id)
		if err != nil {
			return err
		}
		pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
		if !domain.CanForget(m, mem, pl.of(mem)) {
			return apperr.ErrForbidden
		}
		return t.Memories().Delete(ctx, id)
	})
}

// allowed is what the member may do with a memory they read.
func allowed(m identity.Member, mem domain.Memory, p domain.Place) (edit, approve bool) {
	return domain.CanChange(m, mem, p), mem.State == domain.Candidate && domain.CanApprove(m, mem, p) == nil
}

func (s *Service) changeable(ctx context.Context, t Tx, m identity.Member, id uuid.UUID) (domain.Memory, error) {
	mem, err := t.Memories().Get(ctx, id)
	if err != nil {
		return mem, err
	}
	pl := placer{ctx: ctx, t: t, m: m, levels: map[string]spaces.Level{}}
	if !domain.CanChange(m, mem, pl.of(mem)) {
		return mem, apperr.ErrForbidden
	}
	return mem, nil
}

// placer finds where the member stands for memories, remembering each space.
type placer struct {
	ctx    context.Context
	t      Tx
	m      identity.Member
	levels map[string]spaces.Level
}

func (p placer) of(mem domain.Memory) domain.Place {
	pl := domain.Place{Scope: mem.Scope}
	if mem.Space == "" {
		return pl
	}
	l, ok := p.levels[mem.Space]
	if !ok {
		if r, err := p.t.Spaces().Find(p.ctx, mem.Space); err == nil {
			l = r.LevelFor(p.m)
			if r.ArchivedAt != nil {
				l = min(l, spaces.View) // nothing changes in an archived space
			}
		}
		p.levels[mem.Space] = l
	}
	pl.Level = l
	return pl
}
