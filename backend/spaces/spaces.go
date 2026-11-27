// Package spaces manages spaces, their access levels and members.
//
// Access follows Jira. Open spaces let every organization member (not guests)
// view and edit; limited spaces let them view and comment; private spaces show
// outsiders only the name, key and lead. Members are users or groups holding a
// role (Administrator, Member, Viewer); org owners and admins see everything.
package spaces

import (
	"app/platform/apperr"
	"context"
	"errors"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/identity"
	"app/platform/db"
	"app/platform/db/store"
)

// Level is what the caller may do in a space. Each level includes the ones below.
type Level int

const (
	None  Level = iota // sees name, key and lead at most
	View               // view and comment
	Edit               // create and edit work
	Admin              // change settings, access and members
)

var levelNames = [...]string{"none", "view", "edit", "admin"}

func (l Level) String() string { return levelNames[l] }

func (l Level) MarshalText() ([]byte, error) { return []byte(l.String()), nil }

var (
	ErrArchived = apperr.ConflictError("space is archived")
	accesses    = []string{"open", "limited", "private"}
	keyRE       = regexp.MustCompile(`^[A-Z][A-Z0-9_]{1,9}$`)
)

type Person struct {
	ID          uuid.UUID `json:"id"`
	DisplayName string    `json:"display_name"`
}

// Space is what the caller may see. Outsiders of a private space get only
// key, name, lead and permission.
type Space struct {
	ID          *uuid.UUID `json:"id,omitempty"`
	Key         string     `json:"key"`
	Name        string     `json:"name"`
	Description *string    `json:"description,omitempty"`
	Type        string     `json:"type,omitempty"`
	Access      string     `json:"access,omitempty"`
	Lead        *Person    `json:"lead"`
	ArchivedAt  *time.Time `json:"archived_at,omitempty"`
	CreatedAt   *time.Time `json:"created_at,omitempty"`
	Documents   bool       `json:"documents_tab,omitempty"`
	Permission  Level      `json:"permission"`
}

type Member struct {
	ID     uuid.UUID `json:"id"`
	Role   string    `json:"role"`
	User   *Person   `json:"user,omitempty"`
	Group  *Group    `json:"group,omitempty"`
	IsLead bool      `json:"is_space_lead,omitempty"`
}

type Group struct {
	ID      uuid.UUID `json:"id"`
	Name    string    `json:"name"`
	Members *int64    `json:"members,omitempty"`
}

type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

type row struct {
	store.GetSpaceRow
	level Level
}

func level(m identity.Member, r store.GetSpaceRow) Level {
	if !r.Visible {
		return None
	}
	if m.IsAdmin() {
		return Admin
	}
	l := [...]Level{None, View, Edit, Admin}[min(max(r.RoleLevel, 0), 3)]
	if r.LeadUserID != nil && *r.LeadUserID == m.UserID {
		l = max(l, Edit)
	}
	if m.Role != "guest" {
		switch r.Access {
		case "open":
			l = max(l, Edit)
		case "limited":
			l = max(l, View)
		}
	}
	return l
}

func view(r store.GetSpaceRow, l Level) Space {
	s := Space{Key: r.Key, Name: r.Name, Permission: l}
	if r.LeadUserID != nil {
		s.Lead = &Person{ID: *r.LeadUserID, DisplayName: deref(r.LeadName)}
	}
	if l == None {
		return s
	}
	s.ID, s.Description, s.Type, s.Access = &r.ID, r.Description, r.SpaceType, r.Access
	s.ArchivedAt, s.CreatedAt, s.Documents = r.ArchivedAt, &r.CreatedAt, r.DocumentsTab
	return s
}

func (s *Service) tx(ctx context.Context, m identity.Member, fn func(*store.Queries) error) error {
	return db.InTenant(ctx, s.pool, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) error {
		return apperr.DBErr(fn(q))
	})
}

// load finds a space by key and checks the caller holds at least need.
func load(ctx context.Context, q *store.Queries, m identity.Member, key string, need Level) (row, error) {
	r, err := q.GetSpace(ctx, strings.ToUpper(key))
	if err != nil {
		return row{}, err
	}
	out := row{r, level(m, r)}
	if out.level < need {
		return out, apperr.ErrForbidden
	}
	return out, nil
}

// writable is load for changes, which archived spaces refuse.
func writable(ctx context.Context, q *store.Queries, m identity.Member, key string, need Level) (row, error) {
	r, err := load(ctx, q, m, key, need)
	if err == nil && r.ArchivedAt != nil {
		return r, ErrArchived
	}
	return r, err
}

func (s *Service) List(ctx context.Context, m identity.Member, archived bool) ([]Space, error) {
	out := []Space{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		rows, err := q.ListSpaces(ctx, archived)
		for _, r := range rows {
			g := store.GetSpaceRow(r)
			out = append(out, view(g, level(m, g)))
		}
		return err
	})
	return out, err
}

func (s *Service) Get(ctx context.Context, m identity.Member, key string) (Space, error) {
	var out Space
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, err := load(ctx, q, m, key, None)
		out = view(r.GetSpaceRow, r.level)
		return err
	})
	return out, err
}

type CreateInput struct {
	Key         string     `json:"key"`
	Name        string     `json:"name"`
	Description *string    `json:"description"`
	Type        string     `json:"type"`
	Access      string     `json:"access"`
	LeadUserID  *uuid.UUID `json:"lead_user_id"`
}

// Create makes a space. The creator becomes its Administrator and, unless
// another is named, its lead.
func (s *Service) Create(ctx context.Context, m identity.Member, in CreateInput) (Space, error) {
	if in.Type == "" {
		in.Type = "team"
	}
	if in.Access == "" {
		in.Access = "private"
	}
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case !slices.Contains([]string{"owner", "admin", "member"}, m.Role):
		return Space{}, apperr.ErrForbidden
	case !keyRE.MatchString(in.Key):
		return Space{}, apperr.InvalidError("key must be 2-10 uppercase letters, digits or underscores, starting with a letter")
	case in.Name == "" || len(in.Name) > 80:
		return Space{}, apperr.InvalidError("name must be 1-80 characters")
	case !slices.Contains(accesses, in.Access):
		return Space{}, apperr.InvalidError("access must be open, limited or private")
	case in.Type != "team" && in.Type != "company":
		return Space{}, apperr.InvalidError("type must be team or company")
	case in.Type == "company" && !m.IsAdmin():
		return Space{}, apperr.ErrForbidden
	}
	if in.LeadUserID == nil {
		in.LeadUserID = &m.UserID
	}
	var out Space
	err := s.tx(ctx, m, func(q *store.Queries) error {
		id, err := q.CreateSpace(ctx, store.CreateSpaceParams{Key: in.Key, Slug: strings.ToLower(in.Key), Name: in.Name,
			Description: blankNil(in.Description), SpaceType: in.Type, Access: in.Access, LeadUserID: in.LeadUserID})
		if err != nil {
			return err
		}
		role, err := q.GetRoleByName(ctx, store.GetRoleByNameParams{Name: "Administrator", SpaceID: &id})
		if err != nil {
			return err
		}
		if _, err := q.AddSpaceMember(ctx, store.AddSpaceMemberParams{SpaceID: id, RoleID: role, UserID: &m.UserID}); err != nil {
			return err
		}
		r, err := load(ctx, q, m, in.Key, Admin)
		out = view(r.GetSpaceRow, r.level)
		return err
	})
	return out, err
}

type UpdateInput struct {
	Name        *string    `json:"name"`
	Description *string    `json:"description"` // "" clears it
	Access      *string    `json:"access"`
	LeadUserID  *uuid.UUID `json:"lead_user_id"`
	Key         *string    `json:"key"` // old issue keys keep resolving
}

// Update changes settings. Only space administrators and org admins may.
func (s *Service) Update(ctx context.Context, m identity.Member, key string, in UpdateInput) (Space, error) {
	if in.Name != nil {
		if *in.Name = strings.TrimSpace(*in.Name); *in.Name == "" || len(*in.Name) > 80 {
			return Space{}, apperr.InvalidError("name must be 1-80 characters")
		}
	}
	if in.Access != nil && !slices.Contains(accesses, *in.Access) {
		return Space{}, apperr.InvalidError("access must be open, limited or private")
	}
	if in.Description != nil {
		in.Description = ptr(strings.TrimSpace(*in.Description))
	}
	if in.Key != nil {
		if *in.Key = strings.ToUpper(strings.TrimSpace(*in.Key)); !keyRE.MatchString(*in.Key) {
			return Space{}, apperr.InvalidError("key must be 2-10 uppercase letters, digits or underscores, starting with a letter")
		}
	}
	var out Space
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, err := writable(ctx, q, m, key, Admin)
		if err != nil {
			return err
		}
		if in.Key != nil && *in.Key != r.Key {
			if err := q.AliasSpaceIssues(ctx, store.AliasSpaceIssuesParams{OldKey: r.Key, SpaceID: r.ID}); err != nil {
				return err
			}
			key = *in.Key
		} else {
			in.Key = nil
		}
		err = q.UpdateSpace(ctx, store.UpdateSpaceParams{ID: r.ID, Name: in.Name, Description: in.Description,
			Access: in.Access, LeadUserID: in.LeadUserID, Key: in.Key})
		if err != nil {
			return err
		}
		r, err = load(ctx, q, m, key, None)
		out = view(r.GetSpaceRow, r.level)
		return err
	})
	return out, err
}

// SetArchived archives or restores a space. Archived spaces are read-only and
// left out of the default listing.
func (s *Service) SetArchived(ctx context.Context, m identity.Member, key string, archived bool) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, err := load(ctx, q, m, key, Admin)
		if err != nil {
			return err
		}
		return q.SetSpaceArchived(ctx, store.SetSpaceArchivedParams{ID: r.ID, Archived: archived})
	})
}

func (s *Service) Members(ctx context.Context, m identity.Member, key string) ([]Member, error) {
	out := []Member{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, err := load(ctx, q, m, key, View)
		if err != nil {
			return err
		}
		rows, err := q.ListSpaceMembers(ctx, r.ID)
		for _, a := range rows {
			x := Member{ID: a.ID, Role: a.Role, IsLead: a.IsSpaceLead}
			if a.UserID != nil {
				x.User = &Person{ID: *a.UserID, DisplayName: deref(a.UserName)}
			}
			if a.GroupID != nil {
				x.Group = &Group{ID: *a.GroupID, Name: deref(a.GroupName)}
			}
			out = append(out, x)
		}
		return err
	})
	return out, err
}

type MemberInput struct {
	Role    string     `json:"role"`
	UserID  *uuid.UUID `json:"user_id"`
	GroupID *uuid.UUID `json:"group_id"`
}

func (s *Service) AddMember(ctx context.Context, m identity.Member, key string, in MemberInput) (uuid.UUID, error) {
	if (in.UserID == nil) == (in.GroupID == nil) {
		return uuid.Nil, apperr.InvalidError("give exactly one of user_id or group_id")
	}
	var id uuid.UUID
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, err := writable(ctx, q, m, key, Admin)
		if err != nil {
			return err
		}
		role, err := q.GetRoleByName(ctx, store.GetRoleByNameParams{Name: in.Role, SpaceID: &r.ID})
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.InvalidError("role must be Administrator, Member or Viewer")
		}
		if err != nil {
			return err
		}
		id, err = q.AddSpaceMember(ctx, store.AddSpaceMemberParams{SpaceID: r.ID, RoleID: role, UserID: in.UserID, GroupID: in.GroupID})
		return err
	})
	return id, err
}

func (s *Service) RemoveMember(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, err := writable(ctx, q, m, key, Admin)
		if err != nil {
			return err
		}
		n, err := q.RemoveSpaceMember(ctx, store.RemoveSpaceMemberParams{ID: id, SpaceID: r.ID})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

// --- groups: organization-wide, managed by org admins ---

func (s *Service) Groups(ctx context.Context, m identity.Member) ([]Group, error) {
	out := []Group{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		rows, err := q.ListGroups(ctx)
		for _, g := range rows {
			out = append(out, Group{ID: g.ID, Name: g.Name, Members: &g.Members})
		}
		return err
	})
	return out, err
}

func (s *Service) CreateGroup(ctx context.Context, m identity.Member, name string) (uuid.UUID, error) {
	if !m.IsAdmin() {
		return uuid.Nil, apperr.ErrForbidden
	}
	if name = strings.TrimSpace(name); name == "" || len(name) > 80 {
		return uuid.Nil, apperr.InvalidError("name must be 1-80 characters")
	}
	var id uuid.UUID
	err := s.tx(ctx, m, func(q *store.Queries) (err error) {
		id, err = q.CreateGroup(ctx, name)
		return err
	})
	return id, err
}

func (s *Service) SetGroupMember(ctx context.Context, m identity.Member, group, user uuid.UUID, member bool) error {
	if !m.IsAdmin() {
		return apperr.ErrForbidden
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		if ok, err := q.GroupExists(ctx, group); err != nil || !ok {
			return orNotFound(err)
		}
		if member {
			return q.AddGroupMember(ctx, store.AddGroupMemberParams{GroupID: group, UserID: user})
		}
		n, err := q.RemoveGroupMember(ctx, store.RemoveGroupMemberParams{GroupID: group, UserID: user})
		if err == nil && n == 0 {
			return apperr.ErrNotFound
		}
		return err
	})
}

func orNotFound(err error) error {
	if err != nil {
		return err
	}
	return apperr.ErrNotFound
}

func blankNil(s *string) *string {
	if s == nil || strings.TrimSpace(*s) == "" {
		return nil
	}
	return ptr(strings.TrimSpace(*s))
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func ptr[T any](v T) *T { return &v }

// Access is the caller's standing in one space.
type Access struct {
	ID    uuid.UUID
	Key   string
	Level Level
}

// Check finds a space by key inside a tenant transaction and requires need.
// Writes also refuse archived spaces.
func Check(ctx context.Context, q *store.Queries, m identity.Member, key string, need Level, write bool) (Access, error) {
	f := load
	if write {
		f = writable
	}
	r, err := f(ctx, q, m, key, need)
	return Access{ID: r.ID, Key: r.Key, Level: r.level}, err
}
