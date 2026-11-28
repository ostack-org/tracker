package api_test

import (
	"testing"

	"app/cli"
	"app/infrastructure/postgres/memory"
)

// TestMemoryCandidates proposes lessons as candidates that a person approves,
// flags memory that may contradict what is kept, and consolidates.
func TestMemoryCandidates(t *testing.T) {
	c, d := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces/PAY/issues", owner, obj{"title": "Webhook retries"})
	dev, devID := c.join(owner, "acme", "dev@example.com", "member")
	viewer, viewerID := c.join(owner, "acme", "viewer@example.com", "member")
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Member", "user_id": devID})
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Viewer", "user_id": viewerID})
	agent := map[string]string{"X-Agent": "claude_code"}
	tok := c.do(201, "POST", base+"/tokens", dev, obj{"name": "claude", "scopes": cli.AgentScopes})["token"].(string)
	mem := base + "/memory"

	comment := c.do(201, "POST", base+"/issues/PAY-1/comments", dev, obj{"body": "Stripe resends for 3 days"})["id"].(string)
	run := c.doH(200, "PUT", base+"/issues/PAY-1/agent", tok, obj{"status": "working"}, agent)["run"].(obj)["id"].(string)

	// A lesson an agent proposes waits as a candidate, unseen by recall.
	lesson := obj{"title": "Stripe test clock needs a fresh customer", "body": "Reusing one fails with a 400.",
		"space": "PAY", "sources": []string{"run:" + run, "comment:" + comment}}
	c.doH(400, "POST", mem+"/proposals", tok, obj{"title": "x", "body": "y", "space": "PAY", "tier": "core"}, agent)
	cand := c.doH(201, "POST", mem+"/proposals", tok, lesson, agent)["memory"].(obj)
	if cand["state"] != "candidate" || cand["trust"] != "untrusted" || len(cand["sources"].([]any)) != 2 {
		t.Fatalf("candidate: %v", cand)
	}
	for _, s := range cand["sources"].([]any) {
		if s.(obj)["ref"] != "PAY-1" {
			t.Fatalf("source: %v", s)
		}
	}
	id := cand["id"].(string)
	if again := c.doH(200, "POST", mem+"/proposals", tok, lesson, agent)["memory"].(obj); again["id"] != id {
		t.Fatalf("proposed twice: %v", again)
	}
	if hits := c.do(200, "POST", mem+"/search", dev, obj{"query": "stripe test clock"})["hits"].([]any); len(hits) != 0 {
		t.Fatalf("candidate recalled: %v", hits)
	}
	if got := c.do(200, "POST", mem+"/open", dev, obj{"ids": []string{id}})["memories"].([]any); len(got) != 0 {
		t.Fatalf("candidate opened: %v", got)
	}
	if l := c.do(200, "GET", mem+"?state=candidate", dev, nil)["memories"].([]any); len(l) != 1 || l[0].(obj)["can_approve"] != true {
		t.Fatalf("candidates: %v", l)
	}
	if l := c.do(200, "GET", mem+"?state=candidate", viewer, nil)["memories"].([]any); len(l) != 1 || l[0].(obj)["can_approve"] != nil {
		t.Fatalf("viewer's candidates: %v", l)
	}
	c.do(400, "GET", mem+"?state=superseded", dev, nil)
	c.do(400, "POST", mem+"/proposals", dev, obj{"title": "PAY-1 is now in progress", "body": "x", "space": "PAY"})

	// Agents and viewers may not approve; a member may, once.
	c.doH(403, "POST", mem+"/"+id+"/approve", tok, nil, agent)
	c.do(403, "POST", mem+"/"+id+"/approve", viewer, nil)
	if ok := c.do(200, "POST", mem+"/"+id+"/approve", dev, nil); ok["state"] != "active" {
		t.Fatalf("approved: %v", ok)
	}
	c.do(409, "POST", mem+"/"+id+"/approve", dev, nil)
	if hits := c.do(200, "POST", mem+"/search", dev, obj{"query": "stripe test clock"})["hits"].([]any); len(hits) != 1 {
		t.Fatalf("approved not recalled: %v", hits)
	}

	// A memory like an active one in the same place says it may contradict it.
	first := c.do(201, "POST", mem, dev, obj{"title": "Stripe test clock needs a new customer each run",
		"body": "Create one per test.", "space": "PAY", "kind": "convention"})["memory"].(obj)["id"]
	kept := c.do(201, "POST", mem, dev, obj{"title": "Stripe test clock needs one shared customer",
		"body": "Creating customers is slow; share one per suite.", "space": "PAY", "kind": "decision"})
	if cs := kept["conflicts"].([]any); len(cs) != 1 || cs[0].(obj)["id"] != first {
		t.Fatalf("conflicts: %v", kept)
	}

	// Consolidation retires older handoffs and expires old candidates.
	c.do(201, "POST", mem, dev, obj{"title": "Handoff one", "body": "Did the retries.", "issue": "PAY-1", "scope": "issue", "kind": "handoff"})
	c.do(201, "POST", mem, dev, obj{"title": "Handoff two", "body": "Did the backoff.", "issue": "PAY-1", "scope": "issue", "kind": "handoff"})
	// Whoever may approve a candidate may reject it, though they did not write it.
	rejected := c.doH(201, "POST", mem+"/proposals", dev, obj{"title": "Wrong lesson", "body": "Nope.", "space": "PAY"}, agent)["memory"].(obj)["id"].(string)
	c.do(403, "DELETE", mem+"/"+rejected, viewer, nil)
	c.do(204, "DELETE", mem+"/"+rejected, owner, nil)
	c.doH(201, "POST", mem+"/proposals", dev, obj{"title": "Old lesson", "body": "Something.", "space": "PAY"}, agent)
	done, err := memory.NewHousekeeper(d.App).Consolidate(t.Context(), 0)
	if err != nil || done.Retired != 1 || done.Expired != 1 {
		t.Fatalf("consolidated: %+v %v", done, err)
	}
	if l := c.do(200, "GET", mem+"?scope=issue", dev, nil)["memories"].([]any); len(l) != 1 || l[0].(obj)["title"] != "Handoff two" {
		t.Fatalf("handoffs: %v", l)
	}
}
