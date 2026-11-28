// Package identity holds users, sessions, organizations, invites and API tokens,
// and the rules about them.
package identity

import (
	"slices"

	"github.com/google/uuid"
)

// Scopes an API token may carry. Identity management always needs a login session.
var Scopes = []string{
	"org:read", "spaces:read", "spaces:write", "issues:read", "issues:write",
	"memory:read", "memory:write", "chat:use",
}

// Principal is an authenticated caller.
type Principal struct {
	UserID    uuid.UUID
	SessionID uuid.UUID // zero for API tokens
	TokenOrg  string    // subdomain an API token is bound to
	Scopes    []string
	Agent     string // runtime of the coding agent using an API token, such as claude_code; empty for people
}

func (p Principal) IsSession() bool { return p.SessionID != uuid.Nil }

func (p Principal) Can(scope string) bool {
	return p.IsSession() || slices.Contains(p.Scopes, scope)
}

// Member is a principal acting inside an organization.
type Member struct {
	Principal
	OrgID uuid.UUID
	Role  string
}

func (m Member) IsAdmin() bool { return m.Role == "owner" || m.Role == "admin" }

// CanInvite reports whether m may invite someone with the role.
func (m Member) CanInvite(role string) bool {
	return m.IsAdmin() && (role != "owner" || m.Role == "owner")
}
