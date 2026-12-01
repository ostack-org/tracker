package spaces

import (
	"context"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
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

// ErrArchived refuses changes to an archived space.
var ErrArchived = apperr.ConflictError("space is archived")

// LevelFor is what m may do in the space.
func (r Record) LevelFor(m identity.Member) Level {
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

// IsMember is whether m belongs to the space: holds a role in it, directly or
// through a group, or leads it.
func (r Record) IsMember(m identity.Member) bool {
	return r.RoleLevel > 0 || (r.LeadUserID != nil && *r.LeadUserID == m.UserID)
}

// JoinRole is the role m takes on joining the space by themselves, as in
// Linear: anyone but a guest may join an open space as a Member, or a limited
// one as a Viewer, so joining never grants more than the space already gives.
// Only admins add people to private spaces.
func (r Record) JoinRole(m identity.Member) (string, error) {
	switch {
	case !r.Visible || m.Role == "guest":
		return "", apperr.ErrForbidden
	case r.ArchivedAt != nil:
		return "", ErrArchived
	case r.IsMember(m):
		return "", apperr.ConflictError("you already belong to this space")
	case r.Access == "open":
		return "Member", nil
	case r.Access == "limited":
		return "Viewer", nil
	}
	return "", apperr.ForbiddenError("a space admin adds people to a private space")
}

// Finder looks spaces up as the current tenant user sees them.
type Finder interface {
	// Find returns the space with the upper-case key, or apperr.ErrNotFound.
	Find(ctx context.Context, key string) (Record, error)
}

// Access is the caller's standing in one space.
type Access struct {
	ID    uuid.UUID
	Key   string
	Level Level
}

// Load finds a space by key and requires the caller holds at least need.
func Load(ctx context.Context, spaces Finder, m identity.Member, key string, need Level) (Record, Level, error) {
	r, err := spaces.Find(ctx, strings.ToUpper(key))
	if err != nil {
		return Record{}, None, err
	}
	l := r.LevelFor(m)
	if l < need {
		return r, l, apperr.ErrForbidden
	}
	return r, l, nil
}

// LoadWritable is Load for changes, which archived spaces refuse.
func LoadWritable(ctx context.Context, spaces Finder, m identity.Member, key string, need Level) (Record, Level, error) {
	r, l, err := Load(ctx, spaces, m, key, need)
	if err == nil && r.ArchivedAt != nil {
		return r, l, ErrArchived
	}
	return r, l, err
}

// Check is Load, or LoadWritable when writing, for other contexts to authorize
// work in a space.
func Check(ctx context.Context, spaces Finder, m identity.Member, key string, need Level, write bool) (Access, error) {
	load := Load
	if write {
		load = LoadWritable
	}
	r, l, err := load(ctx, spaces, m, key, need)
	return Access{ID: r.ID, Key: r.Key, Level: l}, err
}
