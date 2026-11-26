package api_test

import (
	"fmt"
	"testing"
)

func TestIssueConfig(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	bob, _ := c.join(owner, "acme", "bob@example.com", "member")
	c.do(201, "POST", "/v1/orgs/acme/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	const base = "/v1/orgs/acme"

	cfg := c.do(200, "GET", base+"/issue-config", bob, nil)
	if len(cfg["issue_types"].([]any)) != 6 || len(cfg["statuses"].([]any)) != 3 ||
		len(cfg["priorities"].([]any)) != 5 || len(cfg["resolutions"].([]any)) != 4 {
		t.Fatalf("defaults: %v", cfg)
	}

	// Organization-wide config is for org admins; a space's own for its admins.
	c.do(403, "POST", base+"/issue-types", alice, obj{"name": "Spike"})
	c.do(403, "POST", base+"/issue-types", bob, obj{"name": "Spike", "space": "PAY"})
	c.do(400, "POST", base+"/issue-types", owner, obj{"name": "Deep", "hierarchy_level": -2})
	c.do(409, "POST", base+"/issue-types", owner, obj{"name": "Task"})
	spike := c.do(201, "POST", base+"/issue-types", alice, obj{"name": "Spike", "space": "PAY"})["id"].(string)
	if n := len(c.do(200, "GET", base+"/issue-config?space=PAY", alice, nil)["issue_types"].([]any)); n != 7 {
		t.Fatalf("space types: %d", n)
	}
	if n := len(c.do(200, "GET", base+"/issue-config", alice, nil)["issue_types"].([]any)); n != 6 {
		t.Fatalf("org types: %d", n)
	}
	c.do(403, "GET", base+"/issue-config?space=PAY", bob, nil)
	c.do(404, "PATCH", base+"/issue-types/"+spike, owner, obj{"name": "Research"}) // wrong scope
	c.do(400, "PATCH", base+"/issue-types/"+spike, alice, obj{"space": "PAY", "hierarchy_level": 1})
	c.do(204, "PATCH", base+"/issue-types/"+spike, alice, obj{"space": "PAY", "name": "Research"})

	// In-use config cannot be deleted.
	c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "Look", "type": "Research"})
	c.do(409, "DELETE", base+"/issue-types/"+spike+"?space=PAY", alice, nil)

	p := c.do(201, "POST", base+"/priorities", owner, obj{"name": "Urgent", "color": "#FF0000", "sort_order": 0})["id"].(string)
	c.do(400, "POST", base+"/priorities", owner, obj{"name": "Bad", "color": "red"})
	c.do(204, "PATCH", base+"/priorities/"+p, owner, obj{"color": "#EE0000"})
	if first := c.do(200, "GET", base+"/issue-config", bob, nil)["priorities"].([]any)[0].(obj); first["name"] != "Urgent" {
		t.Fatalf("priority order: %v", first)
	}
	c.do(204, "DELETE", base+"/priorities/"+p, owner, nil)
	c.do(404, "DELETE", base+"/priorities/"+p, owner, nil)
}

func TestIssues(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, aliceID := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	carol, carolID := c.join(owner, "acme", "carol@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": bobID})
	issues := base + "/spaces/PAY/issues"
	get := func(key string) obj { t.Helper(); return c.do(200, "GET", base+"/issues/"+key, alice, nil) }

	c.do(400, "POST", issues, alice, obj{"title": " "})
	c.do(400, "POST", issues, alice, obj{"title": "x", "type": "Nope"})
	c.do(400, "POST", issues, alice, obj{"title": "x", "due_date": "tomorrow"})
	c.do(400, "POST", issues, alice, obj{"title": "x", "labels": []string{"two words"}})
	c.do(400, "POST", issues, alice, obj{"title": "x", "type": "Sub-task"})
	c.do(400, "POST", issues, alice, obj{"title": "x", "assignee_id": carolID}) // carol cannot see PAY
	c.do(403, "POST", issues, carol, obj{"title": "x"})

	epic := c.do(201, "POST", issues, alice, obj{"title": "Checkout", "type": "Epic"})
	if epic["key"] != "PAY-1" || epic["status"].(obj)["name"] != "To Do" || epic["priority"].(obj)["name"] != "Medium" ||
		epic["reporter"].(obj)["id"] != aliceID || epic["version"].(float64) != 1 || epic["permission"] != "admin" {
		t.Fatalf("epic: %v", epic)
	}
	story := c.do(201, "POST", issues, bob, obj{"title": "Card form", "type": "story", "parent": "pay-1",
		"assignee_id": bobID, "labels": []string{"ui", "ui", "api"}, "due_date": "2026-12-01", "priority": "High"})
	if story["key"] != "PAY-2" || story["parent"].(obj)["key"] != "PAY-1" || story["due_date"] != "2026-12-01" ||
		fmt.Sprint(story["labels"]) != "[api ui]" || story["assignee"].(obj)["id"] != bobID {
		t.Fatalf("story: %v", story)
	}
	c.do(400, "POST", issues, bob, obj{"title": "x", "type": "Epic", "parent": "PAY-1"})
	c.do(400, "POST", issues, bob, obj{"title": "x", "type": "Sub-task", "parent": "PAY-1"})
	sub := c.do(201, "POST", issues, bob, obj{"title": "Validate", "type": "Sub-task", "parent": "PAY-2"})
	if kids := get("PAY-2")["children"].([]any); len(kids) != 1 || kids[0].(obj)["key"] != sub["key"] {
		t.Fatalf("children: %v", kids)
	}

	// Idempotency: the same key and body replays; a different body is refused.
	h := map[string]string{"Idempotency-Key": "k1"}
	first := c.doH(201, "POST", issues, bob, obj{"title": "Once"}, h)
	again := c.doH(200, "POST", issues, bob, obj{"title": "Once"}, h)
	if first["key"] != again["key"] {
		t.Fatalf("replay made %v and %v", first["key"], again["key"])
	}
	c.doH(409, "POST", issues, bob, obj{"title": "Twice"}, h)
	c.doH(201, "POST", issues, alice, obj{"title": "Once"}, h) // keys are per user

	// Updates with optimistic locking.
	c.do(409, "PATCH", base+"/issues/PAY-2", bob, obj{"version": 0, "title": "Old"})
	up := c.do(200, "PATCH", base+"/issues/PAY-2", bob, obj{"version": 1, "title": "Card entry", "assignee_id": nil,
		"due_date": nil, "labels": []string{"ui"}, "description": "Use the **new** form"})
	if up["version"].(float64) != 2 || up["assignee"] != nil || up["due_date"] != nil || up["title"] != "Card entry" {
		t.Fatalf("update: %v", up)
	}
	c.do(409, "PATCH", base+"/issues/PAY-2", bob, obj{"version": 1, "title": "Stale"})
	c.do(400, "PATCH", base+"/issues/PAY-2", bob, obj{"type": "Epic"})
	c.do(400, "PATCH", base+"/issues/PAY-2", bob, obj{"bogus": 1})
	c.do(400, "PATCH", base+"/issues/"+sub["key"].(string), bob, obj{"parent": nil})
	if v := c.do(200, "PATCH", base+"/issues/PAY-2", bob, obj{"title": "Card entry"})["version"].(float64); v != 2 {
		t.Fatal("a no-op update must not bump the version")
	}
	c.do(200, "PATCH", base+"/issues/PAY-2", bob, obj{"type": "Bug", "parent": nil})

	// Transitions.
	ts := c.do(200, "GET", base+"/issues/PAY-2/transitions", bob, nil)["transitions"].([]any)
	if len(ts) != 2 {
		t.Fatalf("transitions: %v", ts)
	}
	c.do(400, "POST", base+"/issues/PAY-2/transitions", bob, obj{"transition": "To Do"})
	c.do(400, "POST", base+"/issues/PAY-2/transitions", bob, obj{"transition": "Done", "resolution": "Maybe"})
	done := c.do(200, "POST", base+"/issues/PAY-2/transitions", bob, obj{"transition": "done", "resolution": "Won't Do"})
	if done["status"].(obj)["category"] != "done" || done["resolution"].(obj)["name"] != "Won't Do" || done["resolved_at"] == nil {
		t.Fatalf("done: %v", done)
	}
	back := c.do(200, "POST", base+"/issues/PAY-2/transitions", bob, obj{"transition": "In Progress"})
	if back["resolution"] != nil || back["resolved_at"] != nil {
		t.Fatalf("reopened: %v", back)
	}

	hist := c.do(200, "GET", base+"/issues/PAY-2/history", alice, nil)["history"].([]any)
	if len(hist) != 4 {
		t.Fatalf("history: %v", hist)
	}
	if ch := hist[0].(obj)["changes"].([]any); len(ch) != 5 {
		t.Fatalf("first change: %v", ch)
	}

	// Listing and filters.
	list := func(q string) []any {
		t.Helper()
		return c.do(200, "GET", issues+q, alice, nil)["issues"].([]any)
	}
	if l := list(""); len(l) != 5 || l[0].(obj)["key"] != "PAY-5" {
		t.Fatalf("list: %v", l)
	}
	if l := list("?category=in_progress"); len(l) != 1 {
		t.Fatalf("in progress: %v", l)
	}
	if l := list("?type=sub-task&parent=PAY-2"); len(l) != 1 {
		t.Fatalf("sub-tasks: %v", l)
	}
	page := c.do(200, "GET", issues+"?limit=2", alice, nil)
	if page["next"] != "4" || len(list("?before=4")) != 3 {
		t.Fatalf("page: %v", page)
	}

	// Outsiders and deletion.
	c.do(404, "GET", base+"/issues/PAY-1", carol, nil) // private: not even its existence
	c.do(404, "GET", base+"/issues/PAY-99", alice, nil)
	c.do(404, "GET", base+"/issues/nonsense", alice, nil)
	c.do(403, "DELETE", base+"/issues/PAY-1", bob, nil)
	c.do(204, "DELETE", base+"/issues/PAY-1", alice, nil)
	c.do(404, "GET", base+"/issues/PAY-1", alice, nil)
	if get("PAY-2")["parent"] != nil {
		t.Fatal("deleted parent still shown")
	}

	// Tokens need issue scopes.
	tok := c.do(201, "POST", base+"/tokens", owner, obj{"name": "r", "scopes": []string{"issues:read"}})["token"].(string)
	c.do(200, "GET", base+"/issues/PAY-2", tok, nil)
	c.do(403, "POST", issues, tok, obj{"title": "x"})
}
