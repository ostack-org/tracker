package memory

import (
	"context"
	"time"

	identity "app/domain/identity"
	"app/shared/apperr"
)

// CanApprove checks that m may approve a candidate memory at p: a person, not
// a coding agent, who could keep it there. Approval is what lets content
// nobody vouched for be recalled.
func CanApprove(m identity.Member, mem Memory, p Place) error {
	if mem.State != Candidate {
		return apperr.ConflictError("this memory is not waiting for approval")
	}
	if m.Agent != "" {
		return apperr.ErrForbidden // only a person approves proposed memory
	}
	return CanAdd(m, p, Archival)
}

// CanForget reports whether m may forget mem: whoever may change it, and,
// for a candidate, whoever may approve it, since rejecting is the other answer.
func CanForget(m identity.Member, mem Memory, p Place) bool {
	return CanChange(m, mem, p) || mem.State == Candidate && CanApprove(m, mem, p) == nil
}

// ConflictLimit is the most memories a new one is reported to contradict.
const ConflictLimit = 3

// Conflicts picks, from active memories in the same place with a similar
// title, those the new one may contradict: other content of a standing kind
// (a decision, convention, preference or fact). The caller decides whether
// the new one supersedes them.
func Conflicts(mem Memory, similar []Memory) []Memory {
	out := []Memory{}
	if !standing(mem.Kind) {
		return out
	}
	h := string(Hash(mem.Title, mem.Body))
	for _, s := range similar {
		if s.ID == mem.ID || !standing(s.Kind) || string(Hash(s.Title, s.Body)) == h {
			continue
		}
		out = append(out, s)
		if len(out) == ConflictLimit {
			break
		}
	}
	return out
}

func standing(k Kind) bool { return !k.Decays() || k == "fact" }

// Consolidation tidies memory in the background: candidates nobody approved
// within CandidateTTL are dropped, and an issue keeps only its latest
// handoff, the older ones superseded.
const (
	CandidateTTL       = 30 * 24 * time.Hour
	ConsolidationEvery = time.Hour
)

// Consolidated says what one consolidation did.
type Consolidated struct {
	Expired int64 // candidates dropped
	Retired int64 // handoffs superseded
}

// Housekeeper consolidates memory across organizations. It only tidies and
// returns counts, never content.
type Housekeeper interface {
	Consolidate(ctx context.Context, candidateTTL time.Duration) (Consolidated, error)
}
