// Package issues creates, reads, updates and transitions issues.
//
// Every change bumps the issue's version (optimistic locking), records history
// and writes an outbox event in the same transaction.
package issues

import (
	"app/platform/apperr"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/identity"
	"app/platform/blob"
	"app/platform/db"
	"app/platform/db/store"
	"app/spaces"
)

var (
	// ErrStale means the issue changed since the caller read it.
	ErrStale        = apperr.ConflictError("issue changed since you read it; fetch it again")
	errKeyReused    = apperr.ConflictError("Idempotency-Key was already used for a different request")
	issueKeyRE      = regexp.MustCompile(`^([A-Za-z][A-Za-z0-9_]*)-([0-9]+)$`)
	defaultType     = "Task"
	defaultPriority = "Medium"
)

const dateLayout = "2006-01-02"

type Service struct {
	pool  *pgxpool.Pool
	files blob.Dir // attachments; empty disables them
}

func New(pool *pgxpool.Pool, files blob.Dir) *Service { return &Service{pool: pool, files: files} }

// --- views ---

type Ref struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type Type struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	HierarchyLevel int32     `json:"hierarchy_level"`
}

type Status struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Category string    `json:"category"`
}

type Summary struct {
	Key            string         `json:"key"`
	Title          string         `json:"title"`
	Type           string         `json:"type,omitempty"`
	Status         string         `json:"status,omitempty"`
	StatusCategory string         `json:"status_category,omitempty"`
	Priority       *string        `json:"priority,omitempty"`
	Assignee       *spaces.Person `json:"assignee,omitempty"`
	UpdatedAt      *time.Time     `json:"updated_at,omitempty"`
}

type Issue struct {
	ID          uuid.UUID      `json:"id"`
	Key         string         `json:"key"`
	Space       string         `json:"space"`
	Title       string         `json:"title"`
	Description *string        `json:"description"`
	Type        Type           `json:"type"`
	Status      Status         `json:"status"`
	Priority    *Ref           `json:"priority"`
	Resolution  *Ref           `json:"resolution"`
	Assignee    *spaces.Person `json:"assignee"`
	Reporter    *spaces.Person `json:"reporter"`
	Creator     *spaces.Person `json:"creator"`
	Parent      *Summary       `json:"parent"`
	Children    []Summary      `json:"children"`
	Labels      []string       `json:"labels"`
	Project     *ProjectRef    `json:"project"`
	Milestone   *Ref           `json:"milestone"`
	StartDate   *string        `json:"start_date"`
	DueDate     *string        `json:"due_date"`
	Version     int32          `json:"version"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	ResolvedAt  *time.Time     `json:"resolved_at"`
	Permission  spaces.Level   `json:"permission"`
	Fields      map[string]any `json:"fields"` // custom field id to value
	Social
}

// ProjectRef is the project an issue belongs to.
type ProjectRef struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Color string    `json:"color"`
	Icon  string    `json:"icon"`
}

// Opt is a PATCH field: absent, null (clear) or a value.
type Opt[T any] struct {
	Set, Null bool
	V         T
}

func (o *Opt[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.Null = true
		return nil
	}
	return json.Unmarshal(b, &o.V)
}

func person(id *uuid.UUID, name *string) *spaces.Person {
	if id == nil {
		return nil
	}
	return &spaces.Person{ID: *id, DisplayName: deref(name)}
}

func date(t *time.Time) *string {
	if t == nil {
		return nil
	}
	return ptr(t.Format(dateLayout))
}

// --- reading ---

// find resolves an issue key, including keys it had before moving.
func find(ctx context.Context, q *store.Queries, key string) (store.GetIssueRow, error) {
	m := issueKeyRE.FindStringSubmatch(key)
	if m == nil {
		return store.GetIssueRow{}, apperr.ErrNotFound
	}
	n, err := strconv.ParseInt(m[2], 10, 64)
	if err != nil {
		return store.GetIssueRow{}, apperr.ErrNotFound
	}
	id, err := q.FindIssue(ctx, store.FindIssueParams{SpaceKey: strings.ToUpper(m[1]), Number: n, Key: strings.ToUpper(key)})
	if err != nil {
		return store.GetIssueRow{}, err
	}
	return q.GetIssue(ctx, id)
}

// open finds an issue and checks the caller's level in its space.
func open(ctx context.Context, q *store.Queries, m identity.Member, key string, need spaces.Level, write bool) (store.GetIssueRow, spaces.Access, error) {
	r, err := find(ctx, q, key)
	if err != nil {
		return r, spaces.Access{}, err
	}
	a, err := spaces.Check(ctx, q, m, r.SpaceKey, need, write)
	return r, a, err
}

// Open is open for other contexts that work on issues inside their own
// transaction, such as boards.
func Open(ctx context.Context, q *store.Queries, m identity.Member, key string, need spaces.Level, write bool) (store.GetIssueRow, spaces.Access, error) {
	r, a, err := open(ctx, q, m, key, need, write)
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.ErrNotFound
	}
	return r, a, err
}

func view(ctx context.Context, q *store.Queries, id uuid.UUID, l spaces.Level) (Issue, error) {
	r, err := q.GetIssue(ctx, id)
	if err != nil {
		return Issue{}, err
	}
	out := Issue{
		ID: r.ID, Key: r.Key, Space: r.SpaceKey, Title: r.Title, Description: r.DescriptionMd,
		Type:      Type{r.TypeID, r.TypeName, r.HierarchyLevel},
		Status:    Status{r.StatusID, r.StatusName, r.StatusCategory},
		Assignee:  person(r.AssigneeID, r.AssigneeName),
		Reporter:  person(r.ReporterID, r.ReporterName),
		Creator:   person(r.CreatorID, r.CreatorName),
		StartDate: date(r.StartDate), DueDate: date(r.DueDate),
		Version: r.Version, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt, ResolvedAt: r.ResolvedAt,
		Permission: l, Children: []Summary{}, Labels: []string{},
	}
	if r.PriorityID != nil {
		out.Priority = &Ref{*r.PriorityID, deref(r.PriorityName)}
	}
	if r.ResolutionID != nil {
		out.Resolution = &Ref{*r.ResolutionID, deref(r.ResolutionName)}
	}
	if r.ParentNumber != nil {
		out.Parent = &Summary{Key: fmt.Sprintf("%s-%d", deref(r.ParentSpaceKey), *r.ParentNumber), Title: deref(r.ParentTitle)}
	}
	kids, err := q.ListChildren(ctx, &r.ID)
	if err != nil {
		return out, err
	}
	for _, k := range kids {
		out.Children = append(out.Children, Summary{Key: k.Key, Title: k.Title, Type: k.TypeName, Status: k.StatusName, StatusCategory: k.StatusCategory})
	}
	labels, err := q.ListIssueLabels(ctx, r.ID)
	if err != nil {
		return out, err
	}
	out.Labels = append(out.Labels, labels...)
	if pr, err := q.IssueProject(ctx, r.ID); err == nil {
		out.Project = &ProjectRef{pr.ProjectID, pr.ProjectName, pr.ProjectColor, pr.ProjectIcon}
		if pr.MilestoneID != nil {
			out.Milestone = &Ref{*pr.MilestoneID, deref(pr.MilestoneName)}
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	vals, err := fieldValues(ctx, q, []uuid.UUID{r.ID})
	if err != nil {
		return out, err
	}
	out.Fields = vals[r.ID]
	if out.Fields == nil {
		out.Fields = map[string]any{}
	}
	social, err := q.IssueSocial(ctx, r.ID)
	out.Social = Social(social)
	return out, err
}

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(*store.Queries) error) error {
	return db.InTenant(ctx, s.pool, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		return apperr.DBErr(fn(q))
	})
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string) (Issue, error) {
	var out Issue
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = view(ctx, q, r.ID, a.Level)
		return err
	})
	return out, err
}

type ListInput struct {
	Status, Category, Type, Assignee, Parent string
	Limit                                    int
	Before                                   int64
}

// List returns a space's issues, newest first. Next is the cursor for the
// following page, or zero at the end.
func (s *Service) List(ctx context.Context, m identity.Member, spaceKey string, in ListInput) (out []Summary, next int64, err error) {
	if in.Limit <= 0 || in.Limit > 100 {
		in.Limit = 50
	}
	p := store.ListIssuesParams{Lim: int32(in.Limit) + 1, Status: blank(in.Status), StatusCategory: blank(in.Category), Type: blank(in.Type)}
	if in.Before > 0 {
		p.Before = &in.Before
	}
	switch in.Assignee {
	case "":
	case "me":
		p.AssigneeID = &m.UserID
	case "unassigned", "none":
		p.Unassigned = true
	default:
		id, err := uuid.Parse(in.Assignee)
		if err != nil {
			return nil, 0, apperr.InvalidError("assignee must be me, unassigned or a user id")
		}
		p.AssigneeID = &id
	}
	out = []Summary{}
	err = s.tx(ctx, m, func(q *store.Queries) error {
		a, err := spaces.Check(ctx, q, m, spaceKey, spaces.View, false)
		if err != nil {
			return err
		}
		p.SpaceID = a.ID
		if in.Parent != "" {
			parent, err := find(ctx, q, in.Parent)
			if err != nil {
				return err
			}
			p.ParentID = &parent.ID
		}
		rows, err := q.ListIssues(ctx, p)
		for i, r := range rows {
			if i == in.Limit {
				next = rows[i-1].IssueNumber
				break
			}
			out = append(out, Summary{Key: r.Key, Title: r.Title, Type: r.TypeName, Status: r.StatusName,
				StatusCategory: r.StatusCategory, Priority: r.PriorityName, Assignee: person(r.AssigneeID, r.AssigneeName),
				UpdatedAt: &r.UpdatedAt})
		}
		return err
	})
	return out, next, err
}

// --- writing ---

type CreateInput struct {
	Title       string                     `json:"title"`
	Description *string                    `json:"description"`
	Type        string                     `json:"type"`     // name or id; default Task
	Priority    *string                    `json:"priority"` // name or id; default Medium
	AssigneeID  *uuid.UUID                 `json:"assignee_id"`
	ReporterID  *uuid.UUID                 `json:"reporter_id"` // default: the caller
	Parent      *string                    `json:"parent"`      // issue key
	Project     *string                    `json:"project"`     // id or name; default: the parent's
	Milestone   *string                    `json:"milestone"`   // id or name, in the project
	Labels      []string                   `json:"labels"`
	StartDate   *string                    `json:"start_date"`
	DueDate     *string                    `json:"due_date"`
	Fields      map[string]json.RawMessage `json:"fields"` // custom field id or name to value
}

// Create adds an issue to a space. With an idempotency key, a repeat of the
// same request returns the first issue and replayed is true.
func (s *Service) Create(ctx context.Context, m identity.Member, spaceKey, idemKey string, in CreateInput) (out Issue, replayed bool, err error) {
	in.Title = strings.TrimSpace(in.Title)
	if err := checkTitle(in.Title); err != nil {
		return out, false, err
	}
	labels, err := cleanLabels(in.Labels)
	if err != nil {
		return out, false, err
	}
	start, err := parseDate(in.StartDate, "start_date")
	if err != nil {
		return out, false, err
	}
	due, err := parseDate(in.DueDate, "due_date")
	if err != nil {
		return out, false, err
	}
	if in.ReporterID == nil {
		in.ReporterID = &m.UserID
	}
	err = s.tx(ctx, m, func(q *store.Queries) error {
		if idemKey != "" {
			body, _ := json.Marshal(in)
			sum := sha256.Sum256(append([]byte("POST "+strings.ToUpper(spaceKey)+"\n"), body...))
			k, err := q.ClaimIdempotencyKey(ctx, store.ClaimIdempotencyKeyParams{Key: idemKey, RequestHash: hex.EncodeToString(sum[:])})
			if err != nil {
				return err
			}
			if !k.Fresh {
				if k.RequestHash != hex.EncodeToString(sum[:]) || k.ResourceID == nil {
					return errKeyReused
				}
				r, err := q.GetIssue(ctx, *k.ResourceID)
				if err != nil {
					return err
				}
				a, err := spaces.Check(ctx, q, m, r.SpaceKey, spaces.View, false)
				if err != nil {
					return err
				}
				replayed = true
				out, err = view(ctx, q, r.ID, a.Level)
				return err
			}
		}

		a, err := spaces.Check(ctx, q, m, spaceKey, spaces.Edit, true)
		if err != nil {
			return err
		}
		ref := in.Type
		if ref == "" {
			ref = defaultType
		}
		typ, err := q.ResolveIssueType(ctx, store.ResolveIssueTypeParams{Ref: ref, SpaceID: a.ID})
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.InvalidError("unknown issue type " + strconv.Quote(ref))
		}
		if err != nil {
			return err
		}
		var parentID *uuid.UUID
		if in.Parent != nil {
			p, err := find(ctx, q, *in.Parent)
			if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, apperr.ErrNotFound) {
				return apperr.InvalidError("parent issue not found")
			}
			if err != nil {
				return err
			}
			if err := checkParent(typ.HierarchyLevel, a.ID, &p); err != nil {
				return err
			}
			parentID = &p.ID
		} else if typ.HierarchyLevel < 0 {
			return apperr.InvalidError("a sub-task needs a parent")
		}
		var priority *uuid.UUID
		if in.Priority != nil {
			id, err := q.ResolvePriority(ctx, store.ResolvePriorityParams{Ref: *in.Priority, SpaceID: a.ID})
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.InvalidError("unknown priority " + strconv.Quote(*in.Priority))
			}
			if err != nil {
				return err
			}
			priority = &id
		} else if id, err := q.ResolvePriority(ctx, store.ResolvePriorityParams{Ref: defaultPriority, SpaceID: a.ID}); err == nil {
			priority = &id
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		for _, u := range []*uuid.UUID{in.AssigneeID, in.ReporterID} {
			if err := checkCanSee(ctx, q, a.ID, u); err != nil {
				return err
			}
		}
		wf, err := q.IssueWorkflow(ctx, store.IssueWorkflowParams{SpaceID: a.ID, TypeID: typ.ID})
		if err != nil {
			return err
		}
		status, err := q.InitialStatus(ctx, wf)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.ConflictError("the space's workflow has no initial status")
		}
		if err != nil {
			return err
		}
		num, err := q.AllocateIssueNumber(ctx, a.ID)
		if err != nil {
			return err
		}
		id, err := q.CreateIssue(ctx, store.CreateIssueParams{SpaceID: a.ID, IssueNumber: num.IssueNumber, Title: in.Title,
			DescriptionMd: blank(deref(in.Description)), ParentID: parentID, TypeID: typ.ID, StatusID: status,
			PriorityID: priority, ReporterID: in.ReporterID, AssigneeID: in.AssigneeID, StartDate: start, DueDate: due})
		if err != nil {
			return err
		}
		if err := setLabels(ctx, q, id, labels); err != nil {
			return err
		}
		if err := initProject(ctx, q, id, parentID, in.Project, in.Milestone); err != nil {
			return err
		}
		if _, err := setFields(ctx, q, id, a.ID, in.Fields); err != nil {
			return err
		}
		// The reporter and creator watch new issues, as in Jira.
		for _, u := range []uuid.UUID{*in.ReporterID, m.UserID} {
			if err := q.AddWatch(ctx, store.AddWatchParams{IssueID: id, UserID: u}); err != nil {
				return err
			}
		}
		key := fmt.Sprintf("%s-%d", num.Key, num.IssueNumber)
		if err := event(ctx, q, a.ID, id, "issue.created", map[string]any{"key": key}); err != nil {
			return err
		}
		if idemKey != "" {
			if err := q.SetIdempotencyResource(ctx, store.SetIdempotencyResourceParams{Key: idemKey, ResourceID: &id}); err != nil {
				return err
			}
		}
		out, err = view(ctx, q, id, a.Level)
		return err
	})
	return out, replayed, err
}

type UpdateInput struct {
	Version     *int32                     `json:"version"` // the version you read; rejects stale writes
	Title       Opt[string]                `json:"title"`
	Description Opt[string]                `json:"description"`
	Type        Opt[string]                `json:"type"`
	Priority    Opt[string]                `json:"priority"`
	AssigneeID  Opt[uuid.UUID]             `json:"assignee_id"`
	ReporterID  Opt[uuid.UUID]             `json:"reporter_id"`
	Parent      Opt[string]                `json:"parent"`
	Project     Opt[string]                `json:"project"`   // id or name; moves the descendants that followed it
	Milestone   Opt[string]                `json:"milestone"` // id or name, in the (new) project
	Labels      Opt[[]string]              `json:"labels"`
	StartDate   Opt[string]                `json:"start_date"`
	DueDate     Opt[string]                `json:"due_date"`
	Fields      map[string]json.RawMessage `json:"fields"` // custom field id or name to value; null clears
}

// change is one history item.
type change struct{ field, fromID, from, toID, to string }

func (s *Service) Update(ctx context.Context, m identity.Member, key string, in UpdateInput) (Issue, error) {
	var out Issue
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		if in.Version != nil && *in.Version != r.Version {
			return ErrStale
		}
		p := store.UpdateIssueParams{ID: r.ID, ExpectedVersion: r.Version, Title: r.Title, DescriptionMd: r.DescriptionMd,
			ParentID: r.ParentID, TypeID: r.TypeID, PriorityID: r.PriorityID, ReporterID: r.ReporterID,
			AssigneeID: r.AssigneeID, StartDate: r.StartDate, DueDate: r.DueDate}
		var changes []change
		add := func(field, fromID, from, toID, to string) {
			if fromID != toID || from != to {
				changes = append(changes, change{field, fromID, from, toID, to})
			}
		}

		if in.Title.Set {
			t := strings.TrimSpace(in.Title.V)
			if err := checkTitle(t); err != nil || in.Title.Null {
				return apperr.InvalidError("title must be 1-255 characters")
			}
			p.Title = t
			add("title", "", r.Title, "", t)
		}
		if in.Description.Set {
			p.DescriptionMd = blank(in.Description.V)
			add("description", "", deref(r.DescriptionMd), "", deref(p.DescriptionMd))
		}
		level := r.HierarchyLevel
		if in.Type.Set {
			if in.Type.Null {
				return apperr.InvalidError("type cannot be empty")
			}
			t, err := q.ResolveIssueType(ctx, store.ResolveIssueTypeParams{Ref: in.Type.V, SpaceID: a.ID})
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.InvalidError("unknown issue type " + strconv.Quote(in.Type.V))
			}
			if err != nil {
				return err
			}
			if t.HierarchyLevel != r.HierarchyLevel {
				return apperr.InvalidError("the new type must be on the same hierarchy level (sub-task, standard, epic, ...)")
			}
			p.TypeID = t.ID
			add("type", r.TypeID.String(), r.TypeName, t.ID.String(), in.Type.V)
		}
		if in.Parent.Set {
			old := ""
			if r.ParentNumber != nil {
				old = fmt.Sprintf("%s-%d", deref(r.ParentSpaceKey), *r.ParentNumber)
			}
			if in.Parent.Null {
				if level < 0 {
					return apperr.InvalidError("a sub-task needs a parent")
				}
				p.ParentID = nil
				add("parent", idStr(r.ParentID), old, "", "")
			} else {
				np, err := find(ctx, q, in.Parent.V)
				if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, apperr.ErrNotFound) {
					return apperr.InvalidError("parent issue not found")
				}
				if err != nil {
					return err
				}
				if err := checkParent(level, a.ID, &np); err != nil {
					return err
				}
				p.ParentID = &np.ID
				add("parent", idStr(r.ParentID), old, np.ID.String(), np.Key)
			}
		}
		if in.Priority.Set {
			if in.Priority.Null {
				p.PriorityID = nil
				add("priority", idStr(r.PriorityID), deref(r.PriorityName), "", "")
			} else {
				id, err := q.ResolvePriority(ctx, store.ResolvePriorityParams{Ref: in.Priority.V, SpaceID: a.ID})
				if errors.Is(err, pgx.ErrNoRows) {
					return apperr.InvalidError("unknown priority " + strconv.Quote(in.Priority.V))
				}
				if err != nil {
					return err
				}
				p.PriorityID = &id
				add("priority", idStr(r.PriorityID), deref(r.PriorityName), id.String(), in.Priority.V)
			}
		}
		for _, f := range []struct {
			name string
			in   Opt[uuid.UUID]
			dst  **uuid.UUID
			old  *uuid.UUID
			from *string
		}{
			{"assignee", in.AssigneeID, &p.AssigneeID, r.AssigneeID, r.AssigneeName},
			{"reporter", in.ReporterID, &p.ReporterID, r.ReporterID, r.ReporterName},
		} {
			if !f.in.Set {
				continue
			}
			*f.dst = nil
			if !f.in.Null {
				if err := checkCanSee(ctx, q, a.ID, &f.in.V); err != nil {
					return err
				}
				*f.dst = &f.in.V
			}
			add(f.name, idStr(f.old), deref(f.from), idStr(*f.dst), idStr(*f.dst))
		}
		for _, f := range []struct {
			name string
			in   Opt[string]
			dst  **time.Time
			old  *time.Time
		}{
			{"start_date", in.StartDate, &p.StartDate, r.StartDate},
			{"due_date", in.DueDate, &p.DueDate, r.DueDate},
		} {
			if !f.in.Set {
				continue
			}
			var v *string
			if !f.in.Null {
				v = &f.in.V
			}
			d, err := parseDate(v, f.name)
			if err != nil {
				return err
			}
			*f.dst = d
			add(f.name, "", deref(date(f.old)), "", deref(date(d)))
		}
		if in.Labels.Set {
			labels, err := cleanLabels(in.Labels.V)
			if err != nil {
				return err
			}
			old, err := q.ListIssueLabels(ctx, r.ID)
			if err != nil {
				return err
			}
			if !slices.Equal(old, labels) {
				if err := setLabels(ctx, q, r.ID, labels); err != nil {
					return err
				}
				add("labels", "", strings.Join(old, " "), "", strings.Join(labels, " "))
			}
		}

		fc, err := setFields(ctx, q, r.ID, a.ID, in.Fields)
		if err != nil {
			return err
		}
		changes = append(changes, fc...)
		move, pc, err := planProject(ctx, q, r.ID, in.Project, in.Milestone)
		if err != nil {
			return err
		}
		changes = append(changes, pc...)

		if len(changes) > 0 {
			n, err := q.UpdateIssue(ctx, p)
			if err != nil {
				return err
			}
			if n == 0 {
				return ErrStale
			}
			if err := move(); err != nil {
				return err
			}
			if err := record(ctx, q, a.ID, r, "issue.updated", changes); err != nil {
				return err
			}
		}
		out, err = view(ctx, q, r.ID, a.Level)
		return err
	})
	return out, err
}

type Transition struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	ToStatus Status    `json:"to_status"`
}

func transitions(ctx context.Context, q *store.Queries, r store.GetIssueRow, spaceID uuid.UUID) ([]Transition, error) {
	wf, err := q.IssueWorkflow(ctx, store.IssueWorkflowParams{SpaceID: spaceID, TypeID: r.TypeID})
	if err != nil {
		return nil, err
	}
	rows, err := q.ListTransitions(ctx, store.ListTransitionsParams{WorkflowID: wf, StatusID: r.StatusID, SpaceID: spaceID})
	out := []Transition{}
	for _, t := range rows {
		out = append(out, Transition{t.ID, t.Name, Status{t.ToStatusID, t.ToStatusName, t.ToStatusCategory}})
	}
	return out, err
}

// Transitions lists the moves available from the issue's current status.
func (s *Service) Transitions(ctx context.Context, m identity.Member, key string) ([]Transition, error) {
	var out []Transition
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		if a.Level < spaces.Edit {
			out = []Transition{}
			return nil
		}
		out, err = transitions(ctx, q, r, a.ID)
		return err
	})
	return out, err
}

type TransitionInput struct {
	Version    *int32  `json:"version"`
	Transition string  `json:"transition"` // id, name, or the target status name
	Resolution *string `json:"resolution"` // for done statuses; default Done
}

// Transition moves an issue along its workflow. Entering a done status sets a
// resolution; leaving one clears it.
func (s *Service) Transition(ctx context.Context, m identity.Member, key string, in TransitionInput) (Issue, error) {
	var out Issue
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		if in.Version != nil && *in.Version != r.Version {
			return ErrStale
		}
		ts, err := transitions(ctx, q, r, a.ID)
		if err != nil {
			return err
		}
		i := slices.IndexFunc(ts, func(t Transition) bool {
			return t.ID.String() == in.Transition || strings.EqualFold(t.Name, in.Transition) || strings.EqualFold(t.ToStatus.Name, in.Transition)
		})
		if i < 0 {
			names := make([]string, len(ts))
			for j, t := range ts {
				names[j] = strconv.Quote(t.Name)
			}
			return apperr.InvalidError("no such transition from " + strconv.Quote(r.StatusName) + "; available: " + strings.Join(names, ", "))
		}
		t := ts[i]
		var resolution *uuid.UUID
		resName := ""
		if t.ToStatus.Category == "done" {
			ref := "Done"
			if in.Resolution != nil {
				ref = *in.Resolution
			}
			id, err := q.ResolveResolution(ctx, ref)
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.InvalidError("unknown resolution " + strconv.Quote(ref))
			}
			if err != nil {
				return err
			}
			resolution, resName = &id, ref
		} else if in.Resolution != nil {
			return apperr.InvalidError("only done statuses take a resolution")
		}
		n, err := q.TransitionIssue(ctx, store.TransitionIssueParams{ID: r.ID, StatusID: t.ToStatus.ID, ResolutionID: resolution, ExpectedVersion: r.Version})
		if err != nil {
			return err
		}
		if n == 0 {
			return ErrStale
		}
		changes := []change{{"status", r.StatusID.String(), r.StatusName, t.ToStatus.ID.String(), t.ToStatus.Name}}
		if idStr(r.ResolutionID) != idStr(resolution) {
			changes = append(changes, change{"resolution", idStr(r.ResolutionID), deref(r.ResolutionName), idStr(resolution), resName})
		}
		if err := record(ctx, q, a.ID, r, "issue.transitioned", changes); err != nil {
			return err
		}
		out, err = view(ctx, q, r.ID, a.Level)
		return err
	})
	return out, err
}

// Delete hides an issue and its sub-tasks. Space administrators only, as in
// Jira's default permissions. Keys are never reused.
func (s *Service) Delete(ctx context.Context, m identity.Member, key string) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Admin, true)
		if err != nil {
			return err
		}
		if _, err := q.DeleteIssue(ctx, r.ID); err != nil {
			return err
		}
		return event(ctx, q, a.ID, r.ID, "issue.deleted", map[string]any{"key": r.Key})
	})
}

type HistoryItem struct {
	Field  string `json:"field"`
	From   string `json:"from,omitempty"`
	To     string `json:"to,omitempty"`
	FromID string `json:"from_id,omitempty"`
	ToID   string `json:"to_id,omitempty"`
}

type HistoryEntry struct {
	At      time.Time      `json:"at"`
	Actor   *spaces.Person `json:"actor"`
	Changes []HistoryItem  `json:"changes"`
}

func (s *Service) History(ctx context.Context, m identity.Member, key string) ([]HistoryEntry, error) {
	out := []HistoryEntry{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		rows, err := q.ListChanges(ctx, r.ID)
		var last uuid.UUID
		for _, c := range rows {
			if c.ID != last || len(out) == 0 {
				out = append(out, HistoryEntry{At: c.CreatedAt, Actor: person(c.ActorID, c.ActorName)})
				last = c.ID
			}
			e := &out[len(out)-1]
			e.Changes = append(e.Changes, HistoryItem{c.FieldName, deref(c.FromText), deref(c.ToText), deref(c.FromID), deref(c.ToID)})
		}
		return err
	})
	return out, err
}

// --- helpers ---

func record(ctx context.Context, q *store.Queries, space uuid.UUID, r store.GetIssueRow, typ string, changes []change) error {
	g, err := q.CreateChangeGroup(ctx, r.ID)
	if err != nil {
		return err
	}
	fields := make([]string, len(changes))
	for i, c := range changes {
		fields[i] = c.field
		if err := q.AddChangeItem(ctx, store.AddChangeItemParams{GroupID: g, Position: int32(i), FieldName: c.field,
			FromID: blank(c.fromID), FromText: blank(c.from), ToID: blank(c.toID), ToText: blank(c.to)}); err != nil {
			return err
		}
	}
	return event(ctx, q, space, r.ID, typ, map[string]any{"key": r.Key, "fields": fields})
}

func event(ctx context.Context, q *store.Queries, space, issue uuid.UUID, typ string, payload map[string]any) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	return q.AddEvent(ctx, store.AddEventParams{SpaceID: &space, Type: typ, EntityID: issue, Payload: b})
}

// checkParent enforces Jira's hierarchy: a sub-task sits under a standard
// issue in the same space; anything else sits one level below its parent.
func checkParent(level int32, space uuid.UUID, p *store.GetIssueRow) error {
	switch {
	case level < 0 && p.HierarchyLevel != 0:
		return apperr.InvalidError("a sub-task's parent must be a standard issue (task, story, bug)")
	case level < 0 && p.SpaceID != space:
		return apperr.InvalidError("a sub-task must be in its parent's space")
	case level >= 0 && p.HierarchyLevel != level+1:
		return apperr.InvalidError(fmt.Sprintf("the parent must be one level up (hierarchy level %d)", level+1))
	}
	return nil
}

func checkCanSee(ctx context.Context, q *store.Queries, space uuid.UUID, user *uuid.UUID) error {
	if user == nil {
		return nil
	}
	ok, err := q.UserCanSeeSpace(ctx, store.UserCanSeeSpaceParams{SpaceID: space, UserID: *user})
	if err == nil && !ok {
		return apperr.InvalidError("user " + user.String() + " cannot see this space")
	}
	return err
}

func setLabels(ctx context.Context, q *store.Queries, issue uuid.UUID, labels []string) error {
	if err := q.ClearIssueLabels(ctx, issue); err != nil {
		return err
	}
	for _, l := range labels {
		id, err := q.EnsureLabel(ctx, l)
		if err != nil {
			return err
		}
		if err := q.AddIssueLabel(ctx, store.AddIssueLabelParams{IssueID: issue, LabelID: id}); err != nil {
			return err
		}
	}
	return nil
}

func checkTitle(t string) error {
	if t == "" || len([]rune(t)) > 255 {
		return apperr.InvalidError("title must be 1-255 characters")
	}
	return nil
}

// cleanLabels sorts and dedupes. Labels cannot contain spaces, as in Jira.
func cleanLabels(in []string) ([]string, error) {
	if len(in) > 50 {
		return nil, apperr.InvalidError("at most 50 labels")
	}
	out := []string{}
	for _, l := range in {
		l = strings.TrimSpace(l)
		if l == "" || len(l) > 255 || strings.IndexFunc(l, unicode.IsSpace) >= 0 {
			return nil, apperr.InvalidError("labels must be 1-255 characters without spaces")
		}
		out = append(out, l)
	}
	slices.Sort(out)
	return slices.Compact(out), nil
}

func parseDate(s *string, field string) (*time.Time, error) {
	if s == nil || *s == "" {
		return nil, nil
	}
	t, err := time.Parse(dateLayout, *s)
	if err != nil {
		return nil, apperr.InvalidError(field + " must be YYYY-MM-DD")
	}
	return &t, nil
}

func idStr(id *uuid.UUID) string {
	if id == nil {
		return ""
	}
	return id.String()
}

func blank(s string) *string {
	if s = strings.TrimSpace(s); s == "" {
		return nil
	}
	return &s
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func ptr[T any](v T) *T { return &v }
