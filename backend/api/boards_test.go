package api_test

import (
	"testing"
)

func TestBoards(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	carol, _ := c.join(owner, "acme", "carol@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": bobID})
	mk := func(space string, body obj) string {
		t.Helper()
		return c.do(201, "POST", base+"/spaces/"+space+"/issues", alice, body)["key"].(string)
	}
	p1 := mk("PAY", obj{"title": "one"})
	p2 := mk("PAY", obj{"title": "two", "type": "Bug", "assignee_id": bobID})
	p3 := mk("PAY", obj{"title": "three"})
	mk("PAY", obj{"title": "epic", "type": "Epic"})
	w1 := mk("WEB", obj{"title": "web one"})

	c.do(400, "POST", base+"/boards", alice, obj{"name": "x", "space": "PAY", "type": "gantt"})
	c.do(400, "POST", base+"/boards", alice, obj{"name": "x", "space": "PAY", "criteria": obj{"spaces": []string{"NOPE"}}})
	c.do(400, "POST", base+"/boards", alice, obj{"name": "x", "space": "PAY", "criteria": obj{"status_categories": []string{"later"}}})
	c.do(403, "POST", base+"/boards", carol, obj{"name": "x", "space": "PAY"})
	kb := c.do(201, "POST", base+"/boards", alice, obj{"name": "Flow", "space": "PAY"})
	if cols := kb["columns"].([]any); len(cols) != 3 || cols[0].(obj)["name"] != "To Do" || cols[2].(obj)["name"] != "Done" {
		t.Fatalf("columns: %v", kb["columns"])
	}
	board := base + "/boards/" + kb["id"].(string)
	cardKeys := func(path, tok string) []string {
		t.Helper()
		out := []string{}
		for _, x := range c.do(200, "GET", path, tok, nil)["cards"].([]any) {
			out = append(out, x.(obj)["key"].(string))
		}
		return out
	}
	if got := cardKeys(board+"/cards", bob); len(got) != 3 || got[0] != p1 || got[2] != p3 {
		t.Fatalf("kanban cards (no epics, rank order): %v", got)
	}
	c.do(404, "GET", board, carol, nil) // PAY is private

	// Dragging into a column runs the transition; before/after sets the rank.
	cols := kb["columns"].([]any)
	inProgress := cols[1].(obj)["id"].(string)
	moved := c.do(200, "POST", board+"/move", bob, obj{"issue": p3, "column": inProgress, "before": p1})
	if moved["status"].(obj)["name"] != "In Progress" {
		t.Fatalf("moved: %v", moved["status"])
	}
	if got := cardKeys(board+"/cards", bob); got[0] != p3 || got[1] != p1 {
		t.Fatalf("after move: %v", got)
	}
	c.do(400, "POST", base+"/rank", bob, obj{"issues": []string{p1}, "before": p1})
	c.do(400, "POST", base+"/rank", bob, obj{"issues": []string{p1}})
	c.do(204, "POST", base+"/rank", bob, obj{"issues": []string{p2, p1}, "after": p3})
	if got := cardKeys(board+"/cards", bob); got[0] != p3 || got[1] != p2 || got[2] != p1 {
		t.Fatalf("after rank: %v", got)
	}
	// Repeated insertion at the same spot forces a rebalance, keeping order.
	for range 40 {
		c.do(204, "POST", base+"/rank", bob, obj{"issues": []string{p1}, "before": p2})
		c.do(204, "POST", base+"/rank", bob, obj{"issues": []string{p2}, "before": p1})
	}
	if got := cardKeys(board+"/cards", bob); got[0] != p3 || got[1] != p2 || got[2] != p1 {
		t.Fatalf("after many ranks: %v", got)
	}

	// Natural-language request plus structured criteria, across spaces.
	mine := c.do(201, "POST", base+"/boards", alice, obj{"name": "My bugs", "space": "PAY", "type": "list",
		"request":  "bugs assigned to bob in PAY and WEB",
		"criteria": obj{"spaces": []string{"pay", "WEB"}, "types": []string{"bug"}, "assignees": []string{bobID}}})
	if got := cardKeys(base+"/boards/"+mine["id"].(string)+"/cards", alice); len(got) != 1 || got[0] != p2 {
		t.Fatalf("filtered: %v", got)
	}
	upd := c.do(200, "PATCH", base+"/boards/"+mine["id"].(string), alice, obj{"criteria": obj{"spaces": []string{"PAY", "WEB"}, "text": "one"}})
	if got := cardKeys(base+"/boards/"+mine["id"].(string)+"/cards", alice); len(got) != 2 || upd["request"] != "bugs assigned to bob in PAY and WEB" {
		t.Fatalf("text filter: %v %v", got, upd)
	}
	c.do(403, "PATCH", base+"/boards/"+mine["id"].(string), bob, obj{"name": "mine"})
	c.do(200, "PUT", board+"/columns", alice, obj{"columns": []obj{{"name": "Open", "statuses": []string{"To Do"}}, {"name": "Doing", "statuses": []string{"in progress", "Done"}, "wip_max": 2}}})
	c.do(400, "PUT", board+"/columns", alice, obj{"columns": []obj{{"name": "A", "statuses": []string{"To Do"}}, {"name": "B", "statuses": []string{"To Do"}}}})

	// Scrum: sprints, backlog, completion.
	sb := c.do(201, "POST", base+"/boards", alice, obj{"name": "Sprints", "space": "PAY", "type": "scrum"})
	sboard := base + "/boards/" + sb["id"].(string)
	c.do(400, "POST", board+"/sprints", alice, obj{}) // kanban
	if got := c.do(200, "GET", sboard+"/cards", bob, nil); len(got["cards"].([]any)) != 0 {
		t.Fatalf("no sprint yet: %v", got)
	}
	s1 := c.do(201, "POST", sboard+"/sprints", bob, obj{})
	if s1["name"] != "PAY Sprint 1" || s1["state"] != "future" {
		t.Fatalf("sprint: %v", s1)
	}
	s2 := c.do(201, "POST", sboard+"/sprints", bob, obj{"name": "Next"})
	sprint := base + "/sprints/" + s1["id"].(string)
	c.do(404, "POST", sprint+"/issues", bob, obj{"issues": []string{w1}}) // WEB is private to alice
	c.do(204, "POST", sprint+"/issues", bob, obj{"issues": []string{p1, p2}})
	bl := c.do(200, "GET", sboard+"/backlog", bob, nil)
	if n := len(bl["sprints"].([]any)[0].(obj)["cards"].([]any)); n != 2 {
		t.Fatalf("sprint cards: %d", n)
	}
	if n := len(bl["backlog"].([]any)); n != 1 { // p3; the epic is not shown
		t.Fatalf("backlog: %v", bl["backlog"])
	}
	c.do(409, "POST", sprint+"/complete", bob, nil)
	c.do(200, "POST", sprint+"/start", bob, nil)
	c.do(409, "POST", base+"/sprints/"+s2["id"].(string)+"/start", bob, nil) // one active sprint per board
	activeSprint := func() any {
		t.Helper()
		for _, b := range c.do(200, "GET", base+"/boards?space=PAY", bob, nil)["boards"].([]any) {
			if b.(obj)["id"] == sb["id"] {
				return b.(obj)["active_sprint"]
			}
		}
		t.Fatal("scrum board not listed")
		return nil
	}
	if got, ok := activeSprint().(obj); !ok || got["id"] != s1["id"] || got["name"] != "PAY Sprint 1" {
		t.Fatalf("listed active sprint: %v", got)
	}
	active := c.do(200, "GET", sboard+"/cards", bob, nil)
	if active["sprint"].(obj)["id"] != s1["id"] || len(active["cards"].([]any)) != 2 {
		t.Fatalf("active sprint: %v", active)
	}
	c.do(200, "POST", base+"/issues/"+p1+"/transitions", bob, obj{"transition": "Done"})
	res := c.do(200, "POST", sprint+"/complete", bob, obj{"move_to": s2["id"]})
	if res["completed"].(float64) != 1 || res["incomplete"].(float64) != 1 {
		t.Fatalf("complete: %v", res)
	}
	if got := activeSprint(); got != nil {
		t.Fatalf("no active sprint after completing: %v", got)
	}
	if got := cardKeys(sboard+"/cards?sprint="+s2["id"].(string), bob); len(got) != 1 || got[0] != p2 {
		t.Fatalf("carried over: %v", got)
	}
	c.do(204, "POST", sboard+"/backlog/issues", bob, obj{"issues": []string{p2}})
	c.do(204, "DELETE", base+"/sprints/"+s2["id"].(string), bob, nil)
	c.do(409, "DELETE", sprint, bob, nil)
	c.do(204, "DELETE", sboard, alice, nil)

	// Org-wide search: same criteria, newest first, paged, permission-filtered.
	search := func(tok string, body obj) ([]string, any) {
		t.Helper()
		res := c.do(200, "POST", base+"/search", tok, body)
		out := []string{}
		for _, x := range res["issues"].([]any) {
			out = append(out, x.(obj)["key"].(string))
		}
		return out, res["next"]
	}
	if got, _ := search(carol, obj{"criteria": obj{"text": "one"}}); len(got) != 0 {
		t.Fatalf("carol is in neither private space: %v", got)
	}
	if got, _ := search(bob, obj{"criteria": obj{"text": "one"}}); len(got) != 1 || got[0] != p1 {
		t.Fatalf("bob sees PAY but not WEB: %v", got)
	}
	page1, next := search(alice, obj{"criteria": obj{"spaces": []string{"PAY"}}, "limit": 2})
	if len(page1) != 2 || next == nil {
		t.Fatalf("page 1: %v %v", page1, next)
	}
	page2, _ := search(alice, obj{"criteria": obj{"spaces": []string{"PAY"}}, "limit": 2, "cursor": next})
	if len(page2) == 0 || page2[0] == page1[0] || page2[0] == page1[1] {
		t.Fatalf("page 2: %v after %v", page2, page1)
	}
	if got, _ := search(alice, obj{"criteria": obj{"types": []string{"epic"}}}); len(got) != 1 {
		t.Fatalf("epics by type: %v", got)
	}
	c.do(400, "POST", base+"/search", alice, obj{"limit": 500})
	_ = p2

}
