// Package agents stores agent runs.
package agents

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	application "app/application/agents"
	domain "app/domain/agents"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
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

func (t tx) Runs() domain.Repository { return repository(t) }
func (t tx) Issues() domain.Issues   { return issuespg.NewRepository(t.q) }
func (t tx) Spaces() spaces.Finder   { return spacespg.NewRepository(t.q) }

type repository struct{ q *store.Queries }

// Stored names of the domain's states.
var stored = map[domain.State]string{
	domain.Working: "running", domain.Waiting: "waiting", domain.Blocked: "blocked",
	domain.Done: "succeeded", domain.Failed: "failed", domain.Stopped: "cancelled",
}

func stateOf(s string) domain.State {
	for k, v := range stored {
		if v == s {
			return k
		}
	}
	return domain.Stopped
}

func runOf(r store.LatestRunRow) domain.Run {
	run := domain.Run{ID: r.ID, Runtime: r.Runtime, Person: spaces.PersonOf(r.RequestedByID, r.PersonName),
		State: stateOf(r.State), StartedAt: r.CreatedAt, SeenAt: r.SeenAt, FinishedAt: r.FinishedAt}
	if r.Note != nil {
		run.Note = *r.Note
	}
	if r.IssueID != nil {
		run.Issue = *r.IssueID
	}
	if r.RequestedByID != nil {
		run.PersonID = *r.RequestedByID
	}
	return run
}

func blank(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func (r repository) Latest(ctx context.Context, issue uuid.UUID) (domain.Run, error) {
	row, err := r.q.LatestRun(ctx, &issue)
	return runOf(row), db.MapError(err)
}

func (r repository) Shown(ctx context.Context) ([]domain.Run, error) {
	rows, err := r.q.ShownRuns(ctx)
	if err != nil {
		return nil, db.MapError(err)
	}
	out := make([]domain.Run, len(rows))
	for i, row := range rows {
		out[i] = runOf(store.LatestRunRow{ID: row.ID, IssueID: row.IssueID, Runtime: row.Runtime,
			State: row.State, Note: row.Note, CreatedAt: row.CreatedAt, SeenAt: row.SeenAt,
			FinishedAt: row.FinishedAt, RequestedByID: row.RequestedByID, PersonName: row.PersonName})
		out[i].Key = row.IssueKey
	}
	return out, nil
}

func (r repository) Active(ctx context.Context, issue uuid.UUID) (domain.Run, error) {
	row, err := r.q.ActiveRun(ctx, &issue)
	return runOf(store.LatestRunRow(row)), db.MapError(err)
}

func (r repository) Create(ctx context.Context, issue uuid.UUID, run domain.Run) (uuid.UUID, error) {
	return r.q.CreateRun(ctx, store.CreateRunParams{IssueID: &issue, Runtime: run.Runtime, State: stored[run.State],
		CreatedAt: run.StartedAt, Note: blank(run.Note), FinishedAt: run.FinishedAt})
}

func (r repository) Save(ctx context.Context, run domain.Run) error {
	n, err := r.q.SaveRun(ctx, store.SaveRunParams{ID: run.ID, State: stored[run.State], SeenAt: run.SeenAt,
		Note: blank(run.Note), FinishedAt: run.FinishedAt})
	if err == nil && n == 0 {
		return apperr.ErrNotFound
	}
	return err
}

func (r repository) Touch(ctx context.Context, runtime string) (int64, error) {
	return r.q.TouchRuns(ctx, runtime)
}

// RunIssue implements domain.Finder.
func (r repository) RunIssue(ctx context.Context, id uuid.UUID) (uuid.UUID, error) {
	issue, err := r.q.RunIssue(ctx, id)
	if err != nil {
		return uuid.Nil, db.MapError(err)
	}
	return *issue, nil
}

// NewFinder finds runs for other contexts inside their transactions.
func NewFinder(q *store.Queries) domain.Finder { return repository{q} }
