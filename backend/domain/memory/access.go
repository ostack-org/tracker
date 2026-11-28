package memory

import (
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Place is where a memory belongs, as the caller stands there: Level is the
// caller's in the memory's space (or the issue's), unused for the
// organization and for oneself.
type Place struct {
	Scope Scope
	Level spaces.Level
}

// CanAdd checks that m may keep a memory of the tier in the place: anyone
// for themselves; members (not guests) for the organization; editors for a
// space or issue. Core memory, which starts every session, needs an
// organization admin, a space admin, or is one's own.
func CanAdd(m identity.Member, p Place, t Tier) error {
	switch p.Scope {
	case UserScope:
		return nil
	case OrgScope:
		if m.Role == "guest" || t == Core && !m.IsAdmin() {
			return apperr.ErrForbidden
		}
	default:
		if p.Level < spaces.Edit || t == Core && p.Level < spaces.Admin {
			return apperr.ErrForbidden
		}
	}
	return nil
}

// CanChange reports whether m may edit or forget mem, standing at p. People
// may change what they kept while they can still add it, and admins of the
// place may change anything there. A coding agent changes only its person's
// archival memory: text it read must not rewrite what the team decided.
func CanChange(m identity.Member, mem Memory, p Place) bool {
	own := mem.AuthorID != nil && *mem.AuthorID == m.UserID
	if m.Agent != "" {
		return own && mem.Tier != Core && CanAdd(m, p, Archival) == nil
	}
	if mem.Scope == UserScope {
		return own
	}
	admin := mem.Scope == OrgScope && m.IsAdmin() || mem.Scope != OrgScope && p.Level >= spaces.Admin
	if admin {
		return true
	}
	return own && CanAdd(m, p, mem.Tier) == nil
}
