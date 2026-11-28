package api_test

import (
	"slices"
	"strings"
	"testing"

	"app/cli"
)

func TestWorkflows(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	carol, carolID := c.join(owner, "acme", "carol@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	for _, id := range []string{bobID, carolID} {
		c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": id})
	}

	cfg := c.do(200, "GET", base+"/issue-config", owner, nil)
	status := map[string]string{}
	for _, s := range cfg["statuses"].([]any) {
		status[s.(obj)["name"].(string)] = s.(obj)["id"].(string)
	}
	typ := map[string]string{}
	for _, s := range cfg["issue_types"].([]any) {
		typ[s.(obj)["name"].(string)] = s.(obj)["id"].(string)
	}
	todo, prog, done := status["To Do"], status["In Progress"], status["Done"]

	// Every organization starts with Simple: any status to any other.
	list := c.do(200, "GET", base+"/workflows", bob, nil)["workflows"].([]any)
	simple := list[0].(obj)
	if len(list) != 1 || simple["name"] != "Simple" || simple["default"] != true ||
		len(simple["statuses"].([]any)) != 3 || len(simple["transitions"].([]any)) != 3 || simple["initial_status"] != todo {
		t.Fatalf("seeded workflows: %v", list)
	}

	review := obj{"name": "Review", "statuses": []string{todo, prog, done}, "initial_status": todo,
		"transitions": []obj{
			{"name": "Start", "from": []string{todo}, "to": prog, "actions": []obj{{"type": "assign_actor"}}},
			{"name": "Resolve", "from": []string{prog}, "to": done,
				"conditions": []obj{{"type": "assignee"}, {"type": "space_admin"}}, "any_condition": true,
				"validators": []obj{{"type": "field_required", "field": "description"}, {"type": "comment_required"}, {"type": "subtasks_done"}},
				"actions":    []obj{{"type": "add_label", "value": "shipped"}}},
			{"name": "Reopen", "from": []string{done}, "to": todo, "conditions": []obj{{"type": "person"}}},
		}}
	// Org workflows are for org admins; definitions are checked.
	c.do(403, "POST", base+"/workflows", alice, review)
	c.do(400, "POST", base+"/workflows", owner, obj{"name": "Lost", "statuses": []string{todo, done}, "initial_status": todo, "transitions": []obj{}})
	c.do(400, "POST", base+"/workflows", owner, obj{"name": "Bad", "statuses": []string{todo, done}, "initial_status": todo,
		"transitions": []obj{{"name": "Go", "to": done, "conditions": []obj{{"type": "moon_phase"}}}}})
	c.do(400, "POST", base+"/workflows", owner, obj{"name": "Twice", "statuses": []string{todo, done}, "initial_status": todo,
		"transitions": []obj{{"name": "Go", "to": done}, {"name": "go", "from": []string{todo}, "to": done}}})
	reviewID := c.do(201, "POST", base+"/workflows", owner, review)["id"].(string)
	c.do(409, "POST", base+"/workflows", owner, review)

	// A space admin picks the workflow per work type.
	scheme := base + "/spaces/PAY/workflow-scheme"
	c.do(403, "PUT", scheme, bob, obj{"types": []obj{{"type": typ["Task"], "workflow": reviewID}}})
	c.do(204, "PUT", scheme, alice, obj{"types": []obj{{"type": typ["Task"], "workflow": reviewID}}})
	got := c.do(200, "GET", base+"/workflows?space=PAY", bob, nil)["scheme"].(obj)["types"].([]any)
	if len(got) != 1 || got[0].(obj)["workflow"] != reviewID {
		t.Fatalf("scheme: %v", got)
	}

	issues := base + "/spaces/PAY/issues"
	key := c.do(201, "POST", issues, bob, obj{"title": "Refunds", "type": "task"})["key"].(string)
	issue := base + "/issues/" + key
	names := func(token string) []string {
		var out []string
		for _, t := range c.do(200, "GET", issue+"/transitions", token, nil)["transitions"].([]any) {
			out = append(out, t.(obj)["name"].(string))
		}
		return out
	}
	if n := names(bob); !slices.Equal(n, []string{"Start"}) {
		t.Fatalf("from To Do: %v", n)
	}
	// Start assigns whoever takes it, in the same history entry.
	moved := c.do(200, "POST", issue+"/transitions", bob, obj{"transition": "Start"})
	if moved["status"].(obj)["name"] != "In Progress" || moved["assignee"].(obj)["id"] != bobID {
		t.Fatalf("after Start: %v", moved)
	}
	hist := c.do(200, "GET", issue+"/history", bob, nil)["history"].([]any)
	if ch := hist[len(hist)-1].(obj)["changes"].([]any); len(ch) != 2 || ch[1].(obj)["field"] != "assignee" {
		t.Fatalf("history of Start: %v", ch)
	}

	// Only the assignee or a space admin may resolve; others don't see it.
	if n := names(carol); slices.Contains(n, "Resolve") {
		t.Fatalf("carol sees %v", n)
	}
	denied := c.do(403, "POST", issue+"/transitions", carol, obj{"transition": "Resolve", "comment": "done"})
	if msg, _ := denied["error"].(string); !strings.Contains(msg, "only the assignee or only a space admin") {
		t.Fatalf("forbidden message: %v", denied)
	}
	ts := c.do(200, "GET", issue+"/transitions", bob, nil)["transitions"].([]any)
	if r := ts[slices.IndexFunc(ts, func(t any) bool { return t.(obj)["name"] == "Resolve" })].(obj); r["comment_required"] != true {
		t.Fatalf("Resolve asks for a comment: %v", r)
	}

	// Validators report every problem at once, and nothing moves.
	c.do(201, "POST", issues, bob, obj{"title": "Part", "type": "Sub-task", "parent": key})
	bad := c.do(400, "POST", issue+"/transitions", bob, obj{"transition": "Resolve"})
	msg, _ := bad["error"].(string)
	for _, want := range []string{"description is required", "a comment is required", "open sub-task"} {
		if !strings.Contains(msg, want) {
			t.Fatalf("validation message %q lacks %q", msg, want)
		}
	}
	sub := c.do(200, "GET", issue, bob, nil)["children"].([]any)[0].(obj)["key"].(string)
	c.do(200, "POST", base+"/issues/"+sub+"/transitions", bob, obj{"transition": "Done"})
	c.do(200, "PATCH", issue, bob, obj{"description": "Refund flow"})
	resolved := c.do(200, "POST", issue+"/transitions", bob, obj{"transition": "Resolve", "comment": "Shipped behind the flag"})
	if resolved["status"].(obj)["name"] != "Done" || !slices.Contains(resolved["labels"].([]any), any("shipped")) {
		t.Fatalf("after Resolve: %v", resolved)
	}
	if cs := c.do(200, "GET", issue+"/comments", bob, nil)["comments"].([]any); len(cs) != 1 || cs[0].(obj)["body"] != "Shipped behind the flag" {
		t.Fatalf("comment with the move: %v", cs)
	}
	// Reopen is for people, not their coding agents.
	tok := c.do(201, "POST", base+"/tokens", bob, obj{"name": "claude", "scopes": cli.AgentScopes})["token"].(string)
	c.doH(403, "POST", issue+"/transitions", tok, obj{"transition": "Reopen"}, map[string]string{"X-Agent": "claude_code"})
	c.do(200, "POST", issue+"/transitions", bob, obj{"transition": "Reopen"})

	// Dropping a status issues are in is refused, naming how many.
	wf := c.do(200, "GET", base+"/workflows", owner, nil)["workflows"].([]any)
	r := wf[slices.IndexFunc(wf, func(w any) bool { return w.(obj)["id"] == reviewID })].(obj)
	c.do(200, "POST", issue+"/transitions", bob, obj{"transition": "Start"})
	lean := obj{"version": r["version"], "name": "Review", "statuses": []string{todo, done}, "initial_status": todo,
		"transitions": []obj{{"name": "Done", "to": done}, {"name": "Reopen", "to": todo}}}
	conflict := c.do(409, "PUT", base+"/workflows/"+reviewID, owner, lean)
	if msg, _ := conflict["error"].(string); !strings.Contains(msg, `1 in "In Progress"`) {
		t.Fatalf("stranded message: %v", conflict)
	}
	// A space workflow holds org statuses; switching a type to it checks the
	// space's issues the same way.
	c.do(403, "POST", base+"/workflows", bob, obj{"space": "PAY", "name": "Lean", "statuses": []string{todo, done}, "initial_status": todo,
		"transitions": []obj{{"name": "Done", "to": done}}})
	leanID := c.do(201, "POST", base+"/workflows", alice, obj{"space": "PAY", "name": "Lean", "statuses": []string{todo, done},
		"initial_status": todo, "transitions": []obj{{"name": "Done", "to": done}, {"name": "Reopen", "to": todo}}})["id"].(string)
	c.do(409, "PUT", scheme, alice, obj{"types": []obj{{"type": typ["Task"], "workflow": leanID}}})
	c.do(204, "PUT", scheme, alice, obj{"types": []obj{{"type": typ["Task"], "workflow": reviewID}, {"type": typ["Bug"], "workflow": leanID}}})
	// Another space can't use PAY's workflow.
	c.do(400, "PUT", base+"/spaces/WEB/workflow-scheme", alice, obj{"default": leanID})

	// In use or default workflows stay.
	c.do(409, "DELETE", base+"/workflows/"+reviewID, owner, nil)
	c.do(409, "DELETE", base+"/workflows/"+simple["id"].(string), owner, nil)
	c.do(409, "DELETE", base+"/workflows/"+leanID+"?space=PAY", alice, nil)
	c.do(204, "PUT", scheme, alice, obj{"types": []obj{{"type": typ["Task"], "workflow": reviewID}}})
	c.do(204, "DELETE", base+"/workflows/"+leanID+"?space=PAY", alice, nil)

	// Saving keeps transition ids; the default can move to another workflow.
	c.do(200, "POST", issue+"/transitions", bob, obj{"transition": "Resolve", "comment": "again"})
	keep := r["transitions"].([]any)[0].(obj)
	r["statuses"] = []string{todo, prog, done}
	delete(r, "id")
	delete(r, "space")
	delete(r, "default")
	r["name"] = "Review flow"
	// Statuses keep their place on the diagram; a save without one keeps it.
	r["layout"] = obj{todo: obj{"x": 10, "y": 20}, prog: obj{"x": 1e7, "y": 0}}
	c.do(400, "PUT", base+"/workflows/"+reviewID, owner, r)
	r["layout"] = obj{todo: obj{"x": 10, "y": 20}, prog: obj{"x": -40.5, "y": 300}}
	c.do(204, "PUT", base+"/workflows/"+reviewID, owner, r)
	c.do(409, "PUT", base+"/workflows/"+reviewID, owner, r) // stale version
	wf = c.do(200, "GET", base+"/workflows", owner, nil)["workflows"].([]any)
	r = wf[slices.IndexFunc(wf, func(w any) bool { return w.(obj)["id"] == reviewID })].(obj)
	if r["name"] != "Review flow" || r["transitions"].([]any)[0].(obj)["id"] != keep["id"] {
		t.Fatalf("after save: %v", r)
	}
	placed := func(r obj) map[string]any {
		out := map[string]any{}
		for _, s := range r["statuses"].([]any) {
			out[s.(obj)["id"].(string)] = s.(obj)["position"]
		}
		return out
	}
	if p := placed(r); p[todo].(obj)["y"] != 20.0 || p[prog].(obj)["x"] != -40.5 || p[done] != nil {
		t.Fatalf("layout after save: %v", p)
	}
	r["statuses"] = []string{todo, prog, done}
	r["layout"] = obj{done: obj{"x": 1, "y": 2}}
	for _, k := range []string{"id", "space", "default"} {
		delete(r, k)
	}
	c.do(204, "PUT", base+"/workflows/"+reviewID, owner, r)
	wf = c.do(200, "GET", base+"/workflows", owner, nil)["workflows"].([]any)
	r = wf[slices.IndexFunc(wf, func(w any) bool { return w.(obj)["id"] == reviewID })].(obj)
	if p := placed(r); p[todo].(obj)["x"] != 10.0 || p[done].(obj)["y"] != 2.0 {
		t.Fatalf("layout after partial save: %v", p)
	}
	c.do(403, "POST", base+"/workflows/"+reviewID+"/default", alice, nil)
	c.do(204, "POST", base+"/workflows/"+reviewID+"/default", owner, nil)
	web := c.do(201, "POST", base+"/spaces/WEB/issues", alice, obj{"title": "x"})["key"].(string)
	if ts := c.do(200, "GET", base+"/issues/"+web+"/transitions", alice, nil)["transitions"].([]any); len(ts) != 1 || ts[0].(obj)["name"] != "Start" {
		t.Fatalf("WEB follows the new default: %v", ts)
	}
}
