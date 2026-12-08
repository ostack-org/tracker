package api_test

import "testing"

func TestCustomFields(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": bobID})

	// Organization fields are for org admins; space fields for space admins.
	c.do(403, "POST", base+"/fields", alice, obj{"name": "Estimate", "type": "number"})
	c.do(400, "POST", base+"/fields", owner, obj{"name": "Bad", "type": "formula"})
	c.do(400, "POST", base+"/fields", owner, obj{"name": "Bad", "type": "number", "options": []obj{{"name": "x"}}})
	// Every organization starts with Story points in its template.
	seeded := c.do(200, "GET", base+"/issue-config", owner, nil)["fields"].([]any)
	if len(seeded) != 1 || seeded[0].(obj)["name"] != "Story points" || seeded[0].(obj)["type"] != "number" {
		t.Fatalf("seeded fields: %v", seeded)
	}
	sp := seeded[0].(obj)["id"].(string)
	c.do(409, "POST", base+"/fields", owner, obj{"name": "story points", "type": "text"})
	c.do(403, "POST", base+"/fields", bob, obj{"name": "Team", "type": "select", "space": "PAY"})
	team := c.do(201, "POST", base+"/fields", alice, obj{"name": "Team", "type": "select", "space": "PAY",
		"options": []obj{{"name": "Core"}, {"name": "Growth", "color": "#22AA55"}}})["id"].(string)
	tags := c.do(201, "POST", base+"/fields", alice, obj{"name": "Areas", "type": "multi_select", "space": "PAY",
		"options": []obj{{"name": "API"}, {"name": "UI"}}})["id"].(string)

	cfg := c.do(200, "GET", base+"/issue-config?space=PAY", bob, nil)
	if n := len(cfg["fields"].([]any)); n != 3 {
		t.Fatalf("space fields: %v", cfg["fields"])
	}
	if n := len(c.do(200, "GET", base+"/issue-config?space=WEB", alice, nil)["fields"].([]any)); n != 1 {
		t.Fatalf("WEB sees only org fields: %d", n)
	}
	opts := cfg["fields"].([]any)[1].(obj)["options"].([]any)
	core, growth := opts[0].(obj)["id"].(string), opts[1].(obj)["id"].(string)

	// Values: set on create, change, clear; names work as keys.
	issues := base + "/spaces/PAY/issues"
	i := c.do(201, "POST", issues, bob, obj{"title": "Login", "type": "Story", "fields": obj{sp: 3, "Team": "Core", tags: []string{"API", "UI"}}})
	f := i["fields"].(obj)
	if f[sp] != 3.0 || f[team] != core || len(f[tags].([]any)) != 2 {
		t.Fatalf("values on create: %v", f)
	}
	key := i["key"].(string)
	c.do(400, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{sp: "lots"}})
	c.do(400, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{"Team": "Nope"}})
	c.do(400, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{"Unknown": 1}})
	w := c.do(201, "POST", base+"/spaces/WEB/issues", alice, obj{"title": "x"})["key"].(string)
	c.do(400, "PATCH", base+"/issues/"+w, alice, obj{"fields": obj{team: "Core"}}) // PAY's field
	u := c.do(200, "PATCH", base+"/issues/"+key, bob, obj{"version": 1, "fields": obj{sp: 5, team: nil}})
	if u["fields"].(obj)[sp] != 5.0 || u["fields"].(obj)[team] != nil || u["version"].(float64) != 2 {
		t.Fatalf("after patch: %v", u)
	}
	hist := c.do(200, "GET", base+"/issues/"+key+"/history", bob, nil)["history"].([]any)
	if ch := hist[0].(obj)["changes"].([]any); len(ch) != 2 {
		t.Fatalf("history: %v", ch)
	}

	// Story points pick from a scale: Fibonacci by default, switchable.
	if o := seeded[0].(obj)["options"].([]any); len(o) != 8 || o[5].(obj)["value"] != 8.0 {
		t.Fatalf("default scale: %v", o)
	}
	c.do(400, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{sp: 4}})
	c.do(400, "PATCH", base+"/fields/"+sp, owner, obj{"options": []obj{{"name": "S", "value": 2}, {"name": "M", "value": 2}}})
	c.do(400, "PATCH", base+"/fields/"+sp, owner, obj{"options": []obj{{"name": "S"}}})
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"options": []obj{{"name": "S", "value": 2}, {"name": "M", "value": 3}, {"name": "L", "value": 5}}})
	if v := c.do(200, "GET", base+"/issues/"+key, bob, nil)["fields"].(obj)[sp]; v != 5.0 {
		t.Fatalf("value on the new scale: %v", v)
	}
	c.do(200, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{sp: "M"}})
	hist = c.do(200, "GET", base+"/issues/"+key+"/history", bob, nil)["history"].([]any)
	if ch := hist[len(hist)-1].(obj)["changes"].([]any)[0].(obj); ch["from"] != "L" || ch["to"] != "M" {
		t.Fatalf("scale history: %v", ch)
	}
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"options": []obj{{"name": "1"}, {"name": "2"}}})
	if v := c.do(200, "GET", base+"/issues/"+key, bob, nil)["fields"].(obj)[sp]; v != nil {
		t.Fatalf("off-scale value kept: %v", v)
	}
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"options": []obj{}})
	c.do(200, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{sp: 4}})

	// Removing an option clears its values; renaming keeps them.
	c.do(200, "PATCH", base+"/issues/"+key, bob, obj{"fields": obj{team: "Growth"}})
	c.do(204, "PATCH", base+"/fields/"+team, alice, obj{"space": "PAY", "options": []obj{{"id": growth, "name": "Expansion"}}})
	if v := c.do(200, "GET", base+"/issues/"+key, bob, nil)["fields"].(obj)[team]; v != growth {
		t.Fatalf("renamed option: %v", v)
	}
	c.do(204, "PATCH", base+"/fields/"+team, alice, obj{"space": "PAY", "options": []obj{{"name": "Other"}}})
	if v := c.do(200, "GET", base+"/issues/"+key, bob, nil)["fields"].(obj)[team]; v != nil {
		t.Fatalf("removed option kept: %v", v)
	}
	c.do(400, "PATCH", base+"/fields/"+sp, owner, obj{"type": "text"})
	c.do(404, "DELETE", base+"/fields/"+team, owner, nil) // wrong scope
	c.do(204, "DELETE", base+"/fields/"+team+"?space=PAY", alice, nil)

	// Cards carry values for the board to show.
	b := c.do(201, "POST", base+"/boards", alice, obj{"name": "Flow", "space": "PAY"})
	if cf := b["settings"].(obj)["card_fields"].([]any); cf[0] != "priority" || cf[len(cf)-1] != sp {
		t.Fatalf("default card fields: %v", b["settings"])
	}
	board := base + "/boards/" + b["id"].(string)
	c.do(403, "PATCH", board, bob, obj{"settings": obj{"card_fields": []string{sp}}})
	got := c.do(200, "PATCH", board, alice, obj{"settings": obj{"card_fields": []string{sp, "labels"}}})
	if cf := got["settings"].(obj)["card_fields"].([]any); len(cf) != 2 || cf[0] != sp {
		t.Fatalf("card fields: %v", cf)
	}
	card := c.do(200, "GET", board+"/cards", bob, nil)["cards"].([]any)[0].(obj)
	if card["fields"].(obj)[sp] != 4.0 {
		t.Fatalf("card values: %v", card)
	}
}

// Story points apply to stories only; any field can be limited to some types.
func TestFieldIssueTypes(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	cfg := c.do(200, "GET", base+"/issue-config?space=PAY", alice, nil)
	typeID := map[string]string{}
	for _, t := range cfg["issue_types"].([]any) {
		typeID[t.(obj)["name"].(string)] = t.(obj)["id"].(string)
	}
	field := cfg["fields"].([]any)[0].(obj)
	sp := field["id"].(string)
	if ts := field["issue_types"].([]any); len(ts) != 1 || ts[0] != typeID["Story"] {
		t.Fatalf("story points apply to: %v", ts)
	}

	issues := base + "/spaces/PAY/issues"
	story := c.do(201, "POST", issues, alice, obj{"title": "Story", "type": "Story", "fields": obj{"Story points": 3}})["key"].(string)
	for _, typ := range []string{"Task", "Bug", "Epic", "Initiative"} {
		e := c.do(400, "POST", issues, alice, obj{"title": typ, "type": typ, "fields": obj{"Story points": 3}})
		if e["error"] != `"Story points" doesn't apply to `+typ+` work items` {
			t.Fatalf("%s: %v", typ, e)
		}
	}
	c.do(400, "POST", issues, alice, obj{"title": "Sub", "type": "Sub-task", "parent": story, "fields": obj{"Story points": 1}})
	task := c.do(201, "POST", issues, alice, obj{"title": "Task"})["key"].(string)
	c.do(400, "PATCH", base+"/issues/"+task, alice, obj{"fields": obj{sp: 2}})

	// A required field isn't asked of types it doesn't apply to.
	c.do(200, "PUT", base+"/field-layout?space=PAY", alice, obj{"items": []obj{{"key": sp, "required": true}}})
	c.do(201, "POST", issues, alice, obj{"title": "Another task"})
	c.do(400, "POST", issues, alice, obj{"title": "Unsized", "type": "Story"})
	c.do(200, "DELETE", base+"/field-layout?space=PAY", alice, nil)

	// Opened to all types, then limited again: the task's value is kept, unread.
	c.do(403, "PATCH", base+"/fields/"+sp, alice, obj{"issue_types": []string{}})
	c.do(400, "PATCH", base+"/fields/"+sp, owner, obj{"issue_types": []string{"Saga"}})
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"issue_types": []string{}})
	c.do(200, "PATCH", base+"/issues/"+task, alice, obj{"fields": obj{sp: 2}})
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"issue_types": []string{"Story"}})
	if v := c.do(200, "GET", base+"/issues/"+task, alice, nil)["fields"].(obj)[sp]; v != nil {
		t.Fatalf("hidden value shown: %v", v)
	}
	if v := c.do(200, "GET", base+"/issues/"+story, alice, nil)["fields"].(obj)[sp]; v != 3.0 {
		t.Fatalf("story's value: %v", v)
	}
	c.do(204, "PATCH", base+"/fields/"+sp, owner, obj{"issue_types": []string{"Story", typeID["Task"]}})
	if v := c.do(200, "GET", base+"/issues/"+task, alice, nil)["fields"].(obj)[sp]; v != 2.0 {
		t.Fatalf("value back when reopened: %v", v)
	}

	// A new field may be limited from the start, and a space field to the space's types.
	env := c.do(201, "POST", base+"/fields", alice, obj{"name": "Environment", "type": "text", "space": "PAY", "issue_types": []string{"Bug"}})["id"].(string)
	c.do(400, "PATCH", base+"/issues/"+task, alice, obj{"fields": obj{env: "prod"}})
}

func TestFieldLayout(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	keys := func(l obj) (out []string) {
		for _, it := range l["items"].([]any) {
			k := it.(obj)["key"].(string)
			if it.(obj)["hidden"] == true {
				k = "-" + k
			}
			out = append(out, k)
		}
		return
	}

	l := c.do(200, "GET", base+"/field-layout?space=PAY", alice, nil)
	if k := keys(l); len(k) != 5 || k[0] != "priority" || l["custom"] != false {
		t.Fatalf("default layout: %v", l)
	}
	// The template: org admins only. Unknown keys drop, missing ones follow.
	c.do(403, "PUT", base+"/field-layout", alice, obj{"items": []obj{}})
	c.do(200, "PUT", base+"/field-layout", owner, obj{"items": []obj{{"key": "parent"}, {"key": "nope"}, {"key": "labels", "hidden": true}}})
	if k := keys(c.do(200, "GET", base+"/field-layout?space=PAY", alice, nil)); k[0] != "parent" || k[1] != "-labels" || len(k) != 5 {
		t.Fatalf("template: %v", k)
	}
	// A space overrides it, and template fields added later still show up.
	c.do(200, "PUT", base+"/field-layout?space=PAY", alice, obj{"items": []obj{{"key": "reporter"}, {"key": "priority", "hidden": true}}})
	sp := c.do(201, "POST", base+"/fields", owner, obj{"name": "Estimate", "type": "number"})["id"].(string)
	l = c.do(200, "GET", base+"/field-layout?space=PAY", alice, nil)
	if k := keys(l); k[0] != "reporter" || k[1] != "-priority" || k[len(k)-1] != sp || l["custom"] != true {
		t.Fatalf("override: %v", k)
	}
	if k := keys(c.do(200, "GET", base+"/field-layout", alice, nil)); k[0] != "parent" {
		t.Fatalf("template untouched: %v", k)
	}
	l = c.do(200, "DELETE", base+"/field-layout?space=PAY", alice, nil)
	if k := keys(l); k[0] != "parent" || l["custom"] != false {
		t.Fatalf("reset: %v", k)
	}

	// Required fields: only labels and custom fields, and never hidden.
	issues := base + "/spaces/PAY/issues"
	c.do(400, "PUT", base+"/field-layout?space=PAY", alice, obj{"items": []obj{{"key": "priority", "required": true}}})
	c.do(400, "PUT", base+"/field-layout?space=PAY", alice, obj{"items": []obj{{"key": sp, "required": true, "hidden": true}}})
	l = c.do(200, "PUT", base+"/field-layout?space=PAY", alice, obj{"items": []obj{{"key": "labels", "required": true}, {"key": sp, "required": true}}})
	if it := l["items"].([]any)[0].(obj); it["key"] != "labels" || it["required"] != true {
		t.Fatalf("required kept: %v", l)
	}
	// A new work item must fill them, whether a person or an agent creates it,
	// and hears about every missing one at once.
	e := c.do(400, "POST", issues, alice, obj{"title": "Bare"})
	if e["error"] != `labels and "Estimate" are required` {
		t.Fatalf("missing both: %v", e)
	}
	c.doH(400, "POST", issues, alice, obj{"title": "Half", "labels": []string{"api"}}, map[string]string{"X-Agent": "claude_code"})
	full := c.do(201, "POST", issues, alice, obj{"title": "Full", "labels": []string{"api"}, "fields": obj{"Estimate": 3}})
	// Sub-tasks are quick steps of their parent and need none.
	c.do(201, "POST", issues, alice, obj{"title": "Step", "type": "Sub-task", "parent": full["key"]})
	if l := c.do(200, "GET", issues, alice, nil)["issues"].([]any); len(l) != 2 {
		t.Fatalf("refused items must leave nothing behind: %v", l)
	}
}

func TestStatuses(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	b := c.do(201, "POST", base+"/boards", alice, obj{"name": "Flow", "space": "PAY"})
	board := base + "/boards/" + b["id"].(string)

	c.do(403, "POST", base+"/statuses", alice, obj{"name": "Review"})
	c.do(400, "POST", base+"/statuses", owner, obj{"name": "Review", "category": "later"})
	c.do(409, "POST", base+"/statuses", owner, obj{"name": "Done", "category": "done"})
	review := c.do(201, "POST", base+"/statuses", alice, obj{"name": "In review", "space": "PAY"})["id"].(string)

	// It joins the workflow and the board's middle column.
	i := c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "x"})["key"].(string)
	ok := false
	for _, tr := range c.do(200, "GET", base+"/issues/"+i+"/transitions", alice, nil)["transitions"].([]any) {
		ok = ok || tr.(obj)["to_status"].(obj)["name"] == "In review"
	}
	if !ok {
		t.Fatal("no transition to the new status")
	}
	w := c.do(201, "POST", base+"/spaces/WEB/issues", alice, obj{"title": "y"})["key"].(string)
	for _, tr := range c.do(200, "GET", base+"/issues/"+w+"/transitions", alice, nil)["transitions"].([]any) {
		if tr.(obj)["to_status"].(obj)["name"] == "In review" {
			t.Fatal("WEB offers PAY's status")
		}
	}
	mid := c.do(200, "GET", board, alice, nil)["columns"].([]any)[1].(obj)["statuses"].([]any)
	if len(mid) != 2 || mid[1].(obj)["name"] != "In review" {
		t.Fatalf("board column: %v", mid)
	}

	c.do(204, "PATCH", base+"/statuses/"+review, alice, obj{"space": "PAY", "name": "Reviewing"})
	c.do(200, "POST", base+"/issues/"+i+"/transitions", alice, obj{"transition": "Reviewing"})

	// A status takes a colour from the palette, shown wherever it is.
	c.do(400, "PATCH", base+"/statuses/"+review, alice, obj{"space": "PAY", "color": "#ff0000"})
	c.do(204, "PATCH", base+"/statuses/"+review, alice, obj{"space": "PAY", "color": "purple"})
	if st := c.do(200, "GET", base+"/issues/"+i, alice, nil)["status"].(obj); st["color"] != "purple" {
		t.Fatalf("issue status colour: %v", st)
	}
	if st := c.do(200, "GET", board, alice, nil)["columns"].([]any)[1].(obj)["statuses"].([]any)[1].(obj); st["color"] != "purple" {
		t.Fatalf("board status colour: %v", st)
	}
	c.do(204, "PATCH", base+"/statuses/"+review, alice, obj{"space": "PAY", "color": ""})
	if st := c.do(200, "GET", base+"/issues/"+i, alice, nil)["status"].(obj); st["color"] != nil {
		t.Fatalf("colour not cleared: %v", st)
	}

	c.do(409, "DELETE", base+"/statuses/"+review+"?space=PAY", alice, nil) // in use
	c.do(200, "POST", base+"/issues/"+i+"/transitions", alice, obj{"transition": "To Do"})
	todo := c.do(200, "GET", base+"/issue-config", owner, nil)["statuses"].([]any)[0].(obj)["id"].(string)
	c.do(409, "DELETE", base+"/statuses/"+todo, owner, nil)
	c.do(404, "DELETE", base+"/statuses/"+review, owner, nil) // wrong scope
	c.do(204, "DELETE", base+"/statuses/"+review+"?space=PAY", alice, nil)
	if n := len(c.do(200, "GET", base+"/issue-config?space=PAY", alice, nil)["statuses"].([]any)); n != 3 {
		t.Fatalf("statuses after delete: %d", n)
	}
}
