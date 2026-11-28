// Package memory stores team memory.
package memory

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	application "app/application/memory"
	identity "app/domain/identity"
	domain "app/domain/memory"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	agentspg "app/infrastructure/postgres/agents"
	documentspg "app/infrastructure/postgres/documents"
	issuespg "app/infrastructure/postgres/issues"
	spacespg "app/infrastructure/postgres/spaces"
	"app/infrastructure/postgres/store"
	"app/shared/apperr"
)

type Store struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Store { return &Store{pool} }

func (s *Store) InTenant(ctx context.Context, m identity.Member, fn func(application.Tx) error) error {
	return db.InTenantAs(ctx, s.pool, m.OrgID, m.UserID, m.Agent, func(_ pgx.Tx, q *store.Queries) error {
		return db.MapError(fn(tx{q}))
	})
}

type tx struct{ q *store.Queries }

func (t tx) Memories() domain.Repository { return repository(t) }
func (t tx) Issues() domain.Issues       { return issuespg.NewRepository(t.q) }
func (t tx) Documents() domain.Documents { return documentspg.NewFinder(t.q) }
func (t tx) Spaces() spaces.Finder       { return spacespg.NewRepository(t.q) }
func (t tx) Runs() domain.Runs           { return agentspg.NewFinder(t.q) }

type repository struct{ q *store.Queries }

func memoryOf(r store.GetMemoryRow) domain.Memory {
	m := domain.Memory{ID: r.ID, Scope: domain.Scope(r.Scope), Issue: r.IssueKey, Tier: domain.Tier(r.Tier),
		Kind: domain.Kind(r.Kind), Title: r.Title, Body: r.Body, Tokens: int(r.TokenCount), Importance: r.Importance,
		Trust: domain.Trust(r.Trust), State: domain.State(r.State), Supersedes: r.SupersedesID,
		Author: spaces.PersonOf(r.CreatedByID, r.AuthorName), CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
		Sources: []domain.Source{}, SpaceID: r.SpaceID, IssueID: r.IssueID, AuthorID: r.CreatedByID}
	if r.SpaceKey != nil {
		m.Space = *r.SpaceKey
	}
	if r.Agent != nil {
		m.Agent = *r.Agent
	}
	return m
}

// withSources fills in each memory's sources.
func (r repository) withSources(ctx context.Context, mems []domain.Memory) ([]domain.Memory, error) {
	if len(mems) == 0 {
		return mems, nil
	}
	ids := make([]uuid.UUID, len(mems))
	at := map[uuid.UUID]int{}
	for i, m := range mems {
		ids[i], at[m.ID] = m.ID, i
	}
	rows, err := r.q.MemorySources(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		i := at[row.MemoryID]
		mems[i].Sources = append(mems[i].Sources, domain.Source{Type: domain.SourceType(row.SourceType), Ref: row.IssueKey,
			ID: row.SourceID, Space: row.DocumentSpace, Title: row.DocumentTitle})
	}
	return mems, nil
}

func (r repository) Get(ctx context.Context, id uuid.UUID) (domain.Memory, error) {
	row, err := r.q.GetMemory(ctx, id)
	if err != nil {
		return domain.Memory{}, db.MapError(err)
	}
	mems, err := r.withSources(ctx, []domain.Memory{memoryOf(row)})
	if err != nil {
		return domain.Memory{}, err
	}
	return mems[0], nil
}

func (r repository) Open(ctx context.Context, ids []uuid.UUID) ([]domain.Memory, error) {
	rows, err := r.q.OpenMemories(ctx, ids)
	if err != nil {
		return nil, err
	}
	byID := map[uuid.UUID]domain.Memory{}
	for _, row := range rows {
		byID[row.ID] = memoryOf(store.GetMemoryRow(row))
	}
	out := []domain.Memory{}
	for _, id := range ids {
		if m, ok := byID[id]; ok {
			out = append(out, m)
			delete(byID, id)
		}
	}
	return r.withSources(ctx, out)
}

func narrow(f domain.Filter) (space *uuid.UUID, scope, tier *string) {
	if f.Scope != "" {
		s := string(f.Scope)
		scope = &s
	}
	if f.Tier != "" {
		t := string(f.Tier)
		tier = &t
	}
	return f.Space, scope, tier
}

func (r repository) Search(ctx context.Context, f domain.Filter) ([]domain.Hit, error) {
	space, scope, tier := narrow(f)
	rows, err := r.q.SearchMemories(ctx, store.SearchMemoriesParams{Query: f.Query, Space: space, Scope: scope, Tier: tier, Lim: int32(f.Limit)})
	if err != nil {
		return nil, err
	}
	mems := make([]domain.Memory, len(rows))
	for i, row := range rows {
		mems[i] = memoryOf(store.GetMemoryRow{ID: row.ID, Scope: row.Scope, SpaceKey: row.SpaceKey, IssueKey: row.IssueKey,
			Tier: row.Tier, Kind: row.Kind, Title: row.Title, Body: row.Body, TokenCount: row.TokenCount,
			Importance: row.Importance, Trust: row.Trust, State: row.State, SupersedesID: row.SupersedesID,
			CreatedByID: row.CreatedByID, AuthorName: row.AuthorName, Agent: row.Agent, CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt, SpaceID: row.SpaceID, IssueID: row.IssueID})
	}
	mems, err = r.withSources(ctx, mems)
	if err != nil {
		return nil, err
	}
	hits := make([]domain.Hit, len(rows))
	for i, row := range rows {
		hits[i] = domain.Hit{Type: domain.MemoryHit, Memory: &mems[i], Score: row.Score}
	}
	return hits, nil
}

func (r repository) List(ctx context.Context, f domain.Filter) ([]domain.Memory, error) {
	space, scope, tier := narrow(f)
	var state *string
	if f.State != "" {
		st := string(f.State)
		state = &st
	}
	rows, err := r.q.ListMemories(ctx, store.ListMemoriesParams{State: state, Query: f.Query, Space: space, Scope: scope,
		Tier: tier, Lim: int32(f.Limit)})
	if err != nil {
		return nil, err
	}
	mems := make([]domain.Memory, len(rows))
	for i, row := range rows {
		mems[i] = memoryOf(store.GetMemoryRow(row))
	}
	return r.withSources(ctx, mems)
}

func (r repository) Core(ctx context.Context, f domain.Filter) ([]domain.Memory, error) {
	rows, err := r.q.CoreMemories(ctx, f.Space)
	if err != nil {
		return nil, err
	}
	mems := make([]domain.Memory, len(rows))
	for i, row := range rows {
		mems[i] = memoryOf(store.GetMemoryRow(row))
	}
	return r.withSources(ctx, mems)
}

func (r repository) Duplicate(ctx context.Context, m domain.Memory) (uuid.UUID, error) {
	id, err := r.q.DuplicateMemory(ctx, store.DuplicateMemoryParams{Scope: string(m.Scope), SpaceID: m.SpaceID,
		IssueID: m.IssueID, ContentHash: domain.Hash(m.Title, m.Body), State: string(m.State)})
	return id, db.MapError(err)
}

func (r repository) Create(ctx context.Context, m domain.Memory) (uuid.UUID, error) {
	id, err := r.q.CreateMemory(ctx, store.CreateMemoryParams{Scope: string(m.Scope), SpaceID: m.SpaceID, IssueID: m.IssueID,
		Tier: string(m.Tier), Kind: string(m.Kind), Title: m.Title, Body: m.Body, TokenCount: int32(m.Tokens),
		Importance: m.Importance, Trust: string(m.Trust), State: string(m.State), ContentHash: domain.Hash(m.Title, m.Body),
		SupersedesID: m.Supersedes, Decays: m.Kind.Decays()})
	if err != nil {
		return uuid.Nil, err
	}
	for _, s := range m.Sources {
		if err := r.q.AddMemorySource(ctx, store.AddMemorySourceParams{MemoryID: id, SourceType: string(s.Type), SourceID: s.ID}); err != nil {
			return uuid.Nil, err
		}
	}
	return id, nil
}

func (r repository) Save(ctx context.Context, m domain.Memory) error {
	n, err := r.q.SaveMemory(ctx, store.SaveMemoryParams{ID: m.ID, Title: m.Title, Body: m.Body, Kind: string(m.Kind),
		Tier: string(m.Tier), Importance: m.Importance, TokenCount: int32(m.Tokens),
		ContentHash: domain.Hash(m.Title, m.Body), Decays: m.Kind.Decays()})
	return affected(n, err)
}

func (r repository) Similar(ctx context.Context, m domain.Memory) ([]domain.Memory, error) {
	rows, err := r.q.SimilarMemories(ctx, store.SimilarMemoriesParams{Scope: string(m.Scope), SpaceID: m.SpaceID,
		IssueID: m.IssueID, Title: m.Title})
	if err != nil {
		return nil, err
	}
	mems := make([]domain.Memory, len(rows))
	for i, row := range rows {
		mems[i] = memoryOf(store.GetMemoryRow(row))
	}
	return r.withSources(ctx, mems)
}

func (r repository) Approve(ctx context.Context, id uuid.UUID) error {
	return affected(r.q.ApproveMemory(ctx, id))
}

func (r repository) Supersede(ctx context.Context, id uuid.UUID) error {
	return affected(r.q.SupersedeMemory(ctx, id))
}

func (r repository) Delete(ctx context.Context, id uuid.UUID) error {
	return affected(r.q.DeleteMemory(ctx, id))
}

func affected(n int64, err error) error {
	if err == nil && n == 0 {
		return apperr.ErrNotFound
	}
	return err
}

// Housekeeper consolidates memory across organizations, outside any tenant.
type Housekeeper struct{ pool *pgxpool.Pool }

func NewHousekeeper(pool *pgxpool.Pool) *Housekeeper { return &Housekeeper{pool} }

func (h *Housekeeper) Consolidate(ctx context.Context, candidateTTL time.Duration) (domain.Consolidated, error) {
	row, err := store.New(h.pool).ConsolidateMemory(ctx, candidateTTL.Seconds())
	if err != nil {
		return domain.Consolidated{}, db.MapError(err)
	}
	return domain.Consolidated{Expired: row.Expired, Retired: row.Retired}, nil
}
