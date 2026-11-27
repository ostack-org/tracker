package api_test

import "testing"

func TestProjects(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, aliceID := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	guest, _ := c.join(owner, "acme", "guest@example.com", "guest")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	c.do(201, "POST", base+"/spaces/WEB/members", alice, obj{"role": "Member", "user_id": bobID})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": bobID})

	// Projects are organization-level; guests only read.
	c.do(400, "POST", base+"/projects", alice, obj{"name": " "})
	c.do(400, "POST", base+"/projects", alice, obj{"name": "x", "color": "red"})
	c.do(400, "POST", base+"/projects", alice, obj{"name": "x", "status": "nope"})
	c.do(400, "POST", base+"/projects", alice, obj{"name": "x", "start_date": "2026-05-01", "target_date": "2026-04-01"})
	c.do(403, "POST", base+"/projects", guest, obj{"name": "x"})
	p := c.do(201, "POST", base+"/projects", alice, obj{"name": "Checkout v2", "start_date": "2026-01-05", "target_date": "2026-03-31", "priority": 2})
	pid := p["id"].(string)
	if p["lead"].(obj)["id"] != aliceID || p["status"] != "planned" || len(p["members"].([]any)) != 1 || p["health"] != nil {
		t.Fatalf("new project: %v", p)
	}
	c.do(409, "POST", base+"/projects", bob, obj{"name": "checkout V2"})
	if n := len(c.do(200, "GET", base+"/projects", guest, nil)["projects"].([]any)); n != 1 {
		t.Fatalf("guest sees %d projects", n)
	}

	// Milestones.
	m1 := c.do(201, "POST", base+"/projects/"+pid+"/milestones", bob, obj{"name": "Beta", "target_date": "2026-02-01"})["id"].(string)
	c.do(409, "POST", base+"/projects/"+pid+"/milestones", bob, obj{"name": "beta"})
	c.do(200, "PATCH", base+"/projects/"+pid+"/milestones/"+m1, bob, obj{"description": "Internal"})

	// Work items from different spaces; children follow their parent in.
	epic := c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "Wallet", "type": "Epic", "project": "Checkout v2"})
	if epic["project"].(obj)["id"] != pid {
		t.Fatalf("epic project: %v", epic["project"])
	}
	story := c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "Cards", "parent": epic["key"]})
	if story["project"] == nil || story["project"].(obj)["id"] != pid {
		t.Fatalf("story inherits the project: %v", story["project"])
	}
	c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "Validate", "type": "Sub-task", "parent": story["key"]})
	web := c.do(201, "POST", base+"/spaces/WEB/issues", bob, obj{"title": "Banner"})["key"].(string)
	c.do(400, "PATCH", base+"/issues/"+web, bob, obj{"milestone": "Beta"}) // no project yet
	c.do(400, "PATCH", base+"/issues/"+web, bob, obj{"project": "Nope"})
	w := c.do(200, "PATCH", base+"/issues/"+web, bob, obj{"project": pid, "milestone": "Beta"})
	if w["milestone"].(obj)["name"] != "Beta" {
		t.Fatalf("milestone: %v", w)
	}
	hist := c.do(200, "GET", base+"/issues/"+web+"/history", bob, nil)["history"].([]any)
	if len(hist) == 0 {
		t.Fatal("no history")
	}

	// Items in spaces you can't see stay hidden.
	if n := len(c.do(200, "GET", base+"/projects/"+pid+"/items", guest, nil)["items"].([]any)); n != 0 {
		t.Fatalf("guest sees %d items", n)
	}
	items := c.do(200, "GET", base+"/projects/"+pid+"/items", bob, nil)["items"].([]any)
	if len(items) != 4 {
		t.Fatalf("items: %v", items)
	}
	got := c.do(200, "GET", base+"/projects/"+pid, bob, nil)
	// Leaves only: sub-task and banner; the epic and story have children here.
	if pr := got["progress"].(obj); pr["total"] != 2.0 || pr["done"] != 0.0 {
		t.Fatalf("progress: %v", pr)
	}
	if len(got["spaces"].([]any)) != 2 || got["milestones"].([]any)[0].(obj)["progress"].(obj)["total"] != 1.0 {
		t.Fatalf("project: %v", got)
	}

	// Moving the epic out takes its tree along.
	c.do(200, "PATCH", base+"/issues/"+epic["key"].(string), alice, obj{"project": nil})
	if n := len(c.do(200, "GET", base+"/projects/"+pid+"/items", bob, nil)["items"].([]any)); n != 1 {
		t.Fatalf("after moving the epic out: %d items", n)
	}

	// Updates set health.
	c.do(400, "POST", base+"/projects/"+pid+"/updates", bob, obj{"health": "great", "body": "x"})
	up := c.do(201, "POST", base+"/projects/"+pid+"/updates", bob, obj{"health": "at_risk", "body": "Card provider is late"})
	if h := c.do(200, "GET", base+"/projects/"+pid, bob, nil)["health"]; h != "at_risk" {
		t.Fatalf("health: %v", h)
	}
	c.do(403, "DELETE", base+"/updates/"+up["id"].(string), alice, nil)
	c.do(204, "DELETE", base+"/updates/"+up["id"].(string), bob, nil)

	// Initiatives group projects.
	n := c.do(201, "POST", base+"/initiatives", alice, obj{"name": "Grow revenue", "projects": []string{"Checkout v2"}})
	if n["project_count"] != 1.0 || len(n["projects"].([]any)) != 1 {
		t.Fatalf("initiative: %v", n)
	}
	p2 := c.do(201, "POST", base+"/projects", bob, obj{"name": "Pricing page", "initiatives": []string{"Grow revenue"}})
	if p2["initiatives"].([]any)[0].(obj)["name"] != "Grow revenue" {
		t.Fatalf("project initiatives: %v", p2["initiatives"])
	}
	if l := c.do(200, "GET", base+"/projects?initiative=Grow+revenue", bob, nil)["projects"].([]any); len(l) != 2 {
		t.Fatalf("filtered: %d", len(l))
	}
	c.do(200, "PATCH", base+"/initiatives/Grow%20revenue", bob, obj{"projects": []string{"Pricing page"}, "status": "active"})
	if got := c.do(200, "GET", base+"/initiatives/Grow%20revenue", bob, nil); got["project_count"] != 1.0 || got["status"] != "active" {
		t.Fatalf("after relink: %v", got)
	}

	// Deleting: lead, creator or admin. Items stay in their spaces.
	c.do(403, "DELETE", base+"/projects/"+pid, bob, nil)
	c.do(204, "DELETE", base+"/projects/"+pid, alice, nil)
	if g := c.do(200, "GET", base+"/issues/"+web, bob, nil); g["project"] != nil || g["milestone"] != nil {
		t.Fatalf("after delete: %v", g)
	}
	c.do(403, "DELETE", base+"/initiatives/Grow%20revenue", bob, nil)
	c.do(204, "DELETE", base+"/initiatives/Grow%20revenue", owner, nil)
}
