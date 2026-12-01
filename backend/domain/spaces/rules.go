package spaces

import (
	"regexp"
	"slices"
	"strings"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
)

var (
	accesses = []string{"open", "limited", "private"}
	keyRE    = regexp.MustCompile(`^[A-Z][A-Z0-9_]{1,9}$`)
)

const (
	keyRule    = "key must be 2-10 uppercase letters, digits or underscores, starting with a letter"
	nameRule   = "name must be 1-80 characters"
	accessRule = "access must be open, limited or private"
)

// NewSpace is what is given to create a space.
type NewSpace struct {
	Key         string     `json:"key"`
	Name        string     `json:"name"`
	Description *string    `json:"description"`
	Type        string     `json:"type"`
	Access      string     `json:"access"`
	LeadUserID  *uuid.UUID `json:"lead_user_id"`
}

// Prepare fills in defaults and checks that m may create the space.
func (in NewSpace) Prepare(m identity.Member) (NewSpace, error) {
	if in.Type == "" {
		in.Type = "team"
	}
	if in.Access == "" {
		in.Access = "private"
	}
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case !slices.Contains([]string{"owner", "admin", "member"}, m.Role):
		return in, apperr.ErrForbidden
	case !keyRE.MatchString(in.Key):
		return in, apperr.InvalidError(keyRule)
	case in.Name == "" || len(in.Name) > 80:
		return in, apperr.InvalidError(nameRule)
	case !slices.Contains(accesses, in.Access):
		return in, apperr.InvalidError(accessRule)
	case in.Type != "team" && in.Type != "company":
		return in, apperr.InvalidError("type must be team or company")
	case in.Type == "company" && !m.IsAdmin():
		return in, apperr.ErrForbidden
	}
	if in.LeadUserID == nil {
		in.LeadUserID = &m.UserID
	}
	if in.Description != nil {
		if d := strings.TrimSpace(*in.Description); d == "" {
			in.Description = nil
		} else {
			in.Description = &d
		}
	}
	return in, nil
}

// Changes to a space's settings. Absent fields stay as they are.
type Changes struct {
	Name        *string    `json:"name"`
	Description *string    `json:"description"` // "" clears it
	Access      *string    `json:"access"`
	LeadUserID  *uuid.UUID `json:"lead_user_id"`
	Key         *string    `json:"key"` // old issue keys keep resolving
}

// Prepare checks and normalises the changes.
func (in Changes) Prepare() (Changes, error) {
	if in.Name != nil {
		n := strings.TrimSpace(*in.Name)
		if n == "" || len(n) > 80 {
			return in, apperr.InvalidError(nameRule)
		}
		in.Name = &n
	}
	if in.Access != nil && !slices.Contains(accesses, *in.Access) {
		return in, apperr.InvalidError(accessRule)
	}
	if in.Description != nil {
		d := strings.TrimSpace(*in.Description)
		in.Description = &d
	}
	if in.Key != nil {
		k := strings.ToUpper(strings.TrimSpace(*in.Key))
		if !keyRE.MatchString(k) {
			return in, apperr.InvalidError(keyRule)
		}
		in.Key = &k
	}
	return in, nil
}

// Roles are the fixed space roles, strongest first: an Administrator manages
// settings, access and members, a Member creates and edits work, a Viewer
// views and comments. A user or group holds one role in a space.
var Roles = []string{"Administrator", "Member", "Viewer"}

// CheckRole refuses a name that is not one of Roles.
func CheckRole(role string) error {
	if !slices.Contains(Roles, role) {
		return apperr.InvalidError("role must be Administrator, Member or Viewer")
	}
	return nil
}

// NewMember grants a role to exactly one user or group.
type NewMember struct {
	Role    string     `json:"role"`
	UserID  *uuid.UUID `json:"user_id"`
	GroupID *uuid.UUID `json:"group_id"`
}

func (in NewMember) Check() error {
	if (in.UserID == nil) == (in.GroupID == nil) {
		return apperr.InvalidError("give exactly one of user_id or group_id")
	}
	return CheckRole(in.Role)
}

func CleanGroupName(name string) (string, error) {
	if name = strings.TrimSpace(name); name == "" || len(name) > 80 {
		return name, apperr.InvalidError(nameRule)
	}
	return name, nil
}
