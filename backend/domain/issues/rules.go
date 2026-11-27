package issues

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"app/shared/apperr"
)

// ErrStale means the issue changed since the caller read it.
var ErrStale = apperr.ConflictError("issue changed since you read it; fetch it again")

// ErrKeyReused refuses an idempotency key used for a different request.
var ErrKeyReused = apperr.ConflictError("Idempotency-Key was already used for a different request")

// ErrFileTooLarge means an upload passed MaxAttachment.
var ErrFileTooLarge = errors.New("file too large")

const (
	DefaultType     = "Task"
	DefaultPriority = "Medium"
)

// CheckParent enforces Jira's hierarchy: a sub-task sits under a standard
// issue in the same space; anything else sits one level below its parent.
func CheckParent(level int32, space uuid.UUID, p Record) error {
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

func CheckTitle(t string) error {
	if t == "" || len([]rune(t)) > 255 {
		return apperr.InvalidError("title must be 1-255 characters")
	}
	return nil
}

// CleanLabels sorts and dedupes. Labels cannot contain spaces, as in Jira.
func CleanLabels(in []string) ([]string, error) {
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

// ParseDate reads an optional YYYY-MM-DD date; absent or empty is nil.
func ParseDate(s *string, field string) (*time.Time, error) {
	if s == nil || *s == "" {
		return nil, nil
	}
	t, err := time.Parse(DateLayout, *s)
	if err != nil {
		return nil, apperr.InvalidError(field + " must be YYYY-MM-DD")
	}
	return &t, nil
}

// Blank is the trimmed text, or nil when there is none.
func Blank(s string) *string {
	if s = strings.TrimSpace(s); s == "" {
		return nil
	}
	return &s
}
