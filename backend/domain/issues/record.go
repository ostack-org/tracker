package issues

import (
	"context"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Record is an issue as stored, with the names of what it refers to.
type Record struct {
	ID             uuid.UUID
	Key            string
	SpaceID        uuid.UUID
	SpaceKey       string
	Title          string
	Description    *string
	TypeID         uuid.UUID
	TypeName       string
	HierarchyLevel int32
	StatusID       uuid.UUID
	StatusName     string
	StatusCategory string
	PriorityID     *uuid.UUID
	PriorityName   *string
	ResolutionID   *uuid.UUID
	ResolutionName *string
	AssigneeID     *uuid.UUID
	AssigneeName   *string
	ReporterID     *uuid.UUID
	ReporterName   *string
	CreatorID      *uuid.UUID
	CreatorName    *string
	ParentID       *uuid.UUID
	ParentSpaceKey *string
	ParentNumber   *int64
	ParentTitle    *string
	StartDate      *time.Time
	DueDate        *time.Time
	Version        int32
	CreatedAt      time.Time
	UpdatedAt      time.Time
	ResolvedAt     *time.Time
}

// ParentKey is the parent's key, or empty without a parent.
func (r Record) ParentKey() string {
	if r.ParentNumber == nil {
		return ""
	}
	return Key(deref(r.ParentSpaceKey), *r.ParentNumber)
}

// Finder looks issues up. Both methods return apperr.ErrNotFound.
type Finder interface {
	// IDByKey resolves a space key and number, or a key the issue had before.
	IDByKey(ctx context.Context, spaceKey string, number int64, key string) (uuid.UUID, error)
	Record(ctx context.Context, id uuid.UUID) (Record, error)
}

var keyRE = regexp.MustCompile(`^([A-Za-z][A-Za-z0-9_]*)-([0-9]+)$`)

// Find resolves an issue key, including keys it had before moving.
func Find(ctx context.Context, issues Finder, key string) (Record, error) {
	m := keyRE.FindStringSubmatch(key)
	if m == nil {
		return Record{}, apperr.ErrNotFound
	}
	n, err := strconv.ParseInt(m[2], 10, 64)
	if err != nil {
		return Record{}, apperr.ErrNotFound
	}
	id, err := issues.IDByKey(ctx, strings.ToUpper(m[1]), n, strings.ToUpper(key))
	if err != nil {
		return Record{}, err
	}
	return issues.Record(ctx, id)
}

// Open finds an issue and checks the caller's level in its space. Writing
// refuses archived spaces.
func Open(ctx context.Context, issues Finder, sp spaces.Finder, m identity.Member, key string, need spaces.Level, write bool) (Record, spaces.Access, error) {
	r, err := Find(ctx, issues, key)
	if err != nil {
		return r, spaces.Access{}, err
	}
	a, err := spaces.Check(ctx, sp, m, r.SpaceKey, need, write)
	return r, a, err
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
