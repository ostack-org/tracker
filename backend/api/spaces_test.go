package api_test

import "testing"

// join registers email and adds it to the organization with role.
func (c *client) join(owner, org, email, role string) (token, id string) {
	c.t.Helper()
	token = c.user(email)
	inv := c.do(201, "POST", "/v1/orgs/"+org+"/invites", owner, obj{"email": email, "role": role})
	c.do(200, "POST", "/v1/invites/accept", token, obj{"token": inv["token"]})
	return token, c.do(200, "GET", "/v1/me", token, nil)["user"].(obj)["id"].(string)
}

func TestSpaces(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, aliceID := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	carol, carolID := c.join(owner, "acme", "carol@example.com", "member")
	dana, _ := c.join(owner, "acme", "dana@example.com", "admin")
	gus, _ := c.join(owner, "acme", "gus@example.com", "guest")
	stranger := c.user("x@example.com")
	const base = "/v1/orgs/acme/spaces"

	c.do(400, "POST", base, alice, obj{"key": "pay", "name": "Payments"})
	c.do(400, "POST", base, alice, obj{"key": "PAY", "name": " "})
	c.do(403, "POST", base, gus, obj{"key": "PAY", "name": "Payments"})
	c.do(403, "POST", base, alice, obj{"key": "PAY", "name": "Payments", "type": "company"})
	c.do(404, "POST", base, stranger, obj{"key": "PAY", "name": "Payments"})

	pay := c.do(201, "POST", base, alice, obj{"key": "PAY", "name": "Payments", "description": "Money"})
	if pay["permission"] != "admin" || pay["access"] != "private" || pay["lead"].(obj)["id"] != aliceID {
		t.Fatalf("created: %v", pay)
	}
	c.do(409, "POST", base, bob, obj{"key": "PAY", "name": "Again"})

	perm := func(token string) string {
		t.Helper()
		return c.do(200, "GET", base+"/pay", token, nil)["permission"].(string)
	}

	// Private: outsiders see only name, key, lead and that they are no member.
	stub := c.do(200, "GET", base+"/PAY", bob, nil)
	if len(stub) != 5 || stub["member"] != false || stub["name"] != "Payments" || stub["permission"] != "none" || stub["lead"] == nil {
		t.Fatalf("outsider sees %v", stub)
	}
	if l := c.do(200, "GET", base, bob, nil)["spaces"].([]any); len(l) != 1 || l[0].(obj)["description"] != nil {
		t.Fatalf("outsider list: %v", l)
	}
	c.do(403, "GET", base+"/PAY/members", bob, nil)
	c.do(403, "PATCH", base+"/PAY", bob, obj{"access": "open"})
	c.do(403, "POST", base+"/PAY/archive", bob, nil)
	c.do(404, "GET", base+"/NOPE", bob, nil)
	if perm(dana) != "admin" || perm(owner) != "admin" {
		t.Fatal("org admins must administer every space")
	}

	// Members via user and via group.
	c.do(400, "POST", base+"/PAY/members", alice, obj{"role": "Boss", "user_id": bobID})
	c.do(400, "POST", base+"/PAY/members", alice, obj{"role": "Viewer"})
	c.do(400, "POST", base+"/PAY/members", alice, obj{"role": "Viewer", "user_id": "00000000-0000-0000-0000-000000000001"})
	viewer := c.do(201, "POST", base+"/PAY/members", alice, obj{"role": "Viewer", "user_id": bobID})["id"].(string)
	c.do(409, "POST", base+"/PAY/members", alice, obj{"role": "Viewer", "user_id": bobID})
	c.do(409, "POST", base+"/PAY/members", alice, obj{"role": "Member", "user_id": bobID})
	if perm(bob) != "view" {
		t.Fatal("viewer")
	}
	// One role per member, changed in place.
	c.do(403, "PATCH", base+"/PAY/members/"+viewer, bob, obj{"role": "Administrator"})
	c.do(400, "PATCH", base+"/PAY/members/"+viewer, alice, obj{"role": "Boss"})
	c.do(404, "PATCH", base+"/PAY/members/00000000-0000-0000-0000-000000000001", alice, obj{"role": "Member"})
	c.do(204, "PATCH", base+"/PAY/members/"+viewer, alice, obj{"role": "Member"})
	if perm(bob) != "edit" {
		t.Fatal("role change")
	}
	c.do(204, "PATCH", base+"/PAY/members/"+viewer, alice, obj{"role": "Viewer"})
	c.do(403, "PATCH", base+"/PAY", bob, obj{"name": "Mine"})
	c.do(403, "POST", "/v1/orgs/acme/groups", alice, obj{"name": "devs"})
	group := c.do(201, "POST", "/v1/orgs/acme/groups", owner, obj{"name": "devs"})["id"].(string)
	c.do(204, "POST", "/v1/orgs/acme/groups/"+group+"/members", owner, obj{"user_id": carolID})
	if perm(carol) != "none" {
		t.Fatal("group alone grants nothing")
	}
	c.do(201, "POST", base+"/PAY/members", alice, obj{"role": "Member", "group_id": group})
	if perm(carol) != "edit" {
		t.Fatal("member via group")
	}
	if m := c.do(200, "GET", base+"/PAY/members", bob, nil)["members"].([]any); len(m) != 3 {
		t.Fatalf("members: %v", m)
	}
	c.do(204, "DELETE", "/v1/orgs/acme/groups/"+group+"/members/"+carolID, owner, nil)
	if perm(carol) != "none" {
		t.Fatal("removed from group")
	}

	// Open and limited: every org member except guests.
	c.do(200, "PATCH", base+"/PAY", alice, obj{"access": "open", "description": ""})
	if perm(carol) != "edit" || perm(bob) != "edit" || perm(gus) != "none" {
		t.Fatal("open")
	}
	got := c.do(200, "PATCH", base+"/PAY", alice, obj{"access": "limited", "lead_user_id": bobID})
	if got["description"] != nil || got["lead"].(obj)["id"] != bobID {
		t.Fatalf("update: %v", got)
	}
	if perm(carol) != "view" || perm(gus) != "none" || perm(bob) != "edit" {
		t.Fatal("limited (bob is now lead)")
	}
	// Joining a limited space by yourself makes you a Viewer, never more.
	if got := c.do(200, "GET", base+"/PAY", carol, nil); got["member"] != false {
		t.Fatalf("carol is no member yet: %v", got)
	}
	if got := c.do(200, "POST", base+"/PAY/join", carol, nil); got["member"] != true || got["permission"] != "view" {
		t.Fatalf("join limited: %v", got)
	}
	c.do(409, "POST", base+"/PAY/join", carol, nil)
	c.do(403, "POST", base+"/PAY/join", gus, nil)
	if got := c.do(200, "POST", base+"/PAY/leave", carol, nil); got["member"] != false {
		t.Fatalf("leave: %v", got)
	}
	c.do(409, "POST", base+"/PAY/leave", carol, nil)
	c.do(400, "PATCH", base+"/PAY", alice, obj{"access": "public"})
	c.do(400, "PATCH", base+"/PAY", alice, obj{"lead_user_id": "00000000-0000-0000-0000-000000000001"})

	// Removing a member takes away their role.
	c.do(204, "DELETE", base+"/PAY/members/"+viewer, alice, nil)
	c.do(404, "DELETE", base+"/PAY/members/"+viewer, alice, nil)
	c.do(200, "PATCH", base+"/PAY", alice, obj{"access": "private", "lead_user_id": aliceID})
	if perm(bob) != "none" {
		t.Fatal("removed member")
	}
	c.do(403, "POST", base+"/PAY/join", bob, nil)

	// Archived spaces are hidden by default and read-only until restored.
	c.do(204, "POST", base+"/PAY/archive", alice, nil)
	if l := c.do(200, "GET", base, alice, nil)["spaces"].([]any); len(l) != 0 {
		t.Fatalf("archived listed: %v", l)
	}
	if l := c.do(200, "GET", base+"?archived=true", alice, nil)["spaces"].([]any); len(l) != 1 {
		t.Fatalf("archived missing: %v", l)
	}
	c.do(409, "PATCH", base+"/PAY", alice, obj{"name": "x"})
	c.do(409, "POST", base+"/PAY/members", alice, obj{"role": "Viewer", "user_id": bobID})
	c.do(204, "POST", base+"/PAY/restore", alice, nil)
	c.do(200, "PATCH", base+"/PAY", alice, obj{"name": "Payments 2"})

	// Tokens need the matching scope.
	read := c.do(201, "POST", "/v1/orgs/acme/tokens", alice, obj{"name": "r", "scopes": []string{"spaces:read"}})["token"].(string)
	c.do(200, "GET", base+"/PAY", read, nil)
	c.do(403, "POST", base, read, obj{"key": "OPS", "name": "Ops"})
	c.do(403, "PATCH", base+"/PAY", read, obj{"name": "x"})
}
