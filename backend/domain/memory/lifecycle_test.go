package memory

import (
	"testing"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
)

func TestCheckState(t *testing.T) {
	for _, s := range []string{"PAY-12 is done", "status: in progress", "Moved to Done yesterday",
		"currently assigned to Ana", "PAY-3 has been blocked"} {
		if CheckState(s) == nil {
			t.Errorf("accepted %q", s)
		}
	}
	for _, s := range []string{"Retries back off exponentially", "Done means deployed and verified",
		"Status codes above 499 are retried"} {
		if err := CheckState(s); err != nil {
			t.Errorf("refused %q: %v", s, err)
		}
	}
}

func TestApproveAndConflicts(t *testing.T) {
	person := identity.Member{Principal: identity.Principal{UserID: uuid.New()}, Role: "member"}
	agent := person
	agent.Agent = "claude_code"
	cand := Memory{Scope: SpaceScope, State: Candidate}
	edit, view := Place{Scope: SpaceScope, Level: spaces.Edit}, Place{Scope: SpaceScope, Level: spaces.View}
	if CanApprove(person, cand, edit) != nil || CanApprove(agent, cand, edit) == nil ||
		CanApprove(person, cand, view) == nil || CanApprove(person, Memory{State: Active}, edit) == nil {
		t.Fatal("approval rules")
	}

	mem := Memory{Kind: "decision", Title: "Retries back off", Body: "six tries"}
	same := Memory{ID: uuid.New(), Kind: "convention", Title: "Retries back off", Body: "six tries"}
	other := Memory{ID: uuid.New(), Kind: "convention", Title: "Retries back off", Body: "three tries"}
	note := Memory{ID: uuid.New(), Kind: "note", Title: "Retries back off", Body: "a thought"}
	if got := Conflicts(mem, []Memory{same, other, note}); len(got) != 1 || got[0].ID != other.ID {
		t.Fatalf("conflicts: %v", got)
	}
	if got := Conflicts(Memory{Kind: "handoff"}, []Memory{other}); len(got) != 0 {
		t.Fatalf("handoff conflicts: %v", got)
	}
}
