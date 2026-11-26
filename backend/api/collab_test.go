package api_test

import (
	"strings"
	"testing"
)

func TestCollaboration(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	bob, bobID := c.join(owner, "acme", "bob@example.com", "member")
	carol, carolID := c.join(owner, "acme", "carol@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "SEC", "name": "Secret", "access": "private"})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Member", "user_id": bobID})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Viewer", "user_id": carolID})
	mk := func(space, title string) string {
		t.Helper()
		return c.do(201, "POST", base+"/spaces/"+space+"/issues", alice, obj{"title": title})["key"].(string)
	}
	a, b, s := mk("PAY", "API"), mk("PAY", "UI"), mk("SEC", "Hidden")
	issue := func(k string) string { return base + "/issues/" + k }

	// Links read from either side; an inward phrase flips the direction.
	if n := len(c.do(200, "GET", base+"/link-types", bob, nil)["link_types"].([]any)); n != 4 {
		t.Fatalf("link types: %d", n)
	}
	c.do(400, "POST", issue(a)+"/links", bob, obj{"type": "blocks", "issue": a})
	c.do(400, "POST", issue(a)+"/links", bob, obj{"type": "nope", "issue": b})
	c.do(400, "POST", issue(a)+"/links", bob, obj{"type": "blocks", "issue": s}) // bob cannot see SEC
	c.do(403, "POST", issue(a)+"/links", carol, obj{"type": "blocks", "issue": b})
	l := c.do(201, "POST", issue(b)+"/links", bob, obj{"type": "is blocked by", "issue": a})["links"].([]any)[0].(obj)
	if l["phrase"] != "is blocked by" || l["key"] != a {
		t.Fatalf("link: %v", l)
	}
	if l := c.do(200, "GET", issue(a)+"/links", carol, nil)["links"].([]any)[0].(obj); l["phrase"] != "blocks" || l["key"] != b {
		t.Fatalf("other side: %v", l)
	}
	c.do(409, "POST", issue(a)+"/links", bob, obj{"type": "Blocks", "issue": b})
	// A link to a private issue is invisible to those who cannot see it.
	c.do(201, "POST", issue(a)+"/links", alice, obj{"type": "relates to", "issue": s})
	if n := len(c.do(200, "GET", issue(a)+"/links", bob, nil)["links"].([]any)); n != 1 {
		t.Fatalf("bob sees %d links", n)
	}
	c.do(204, "DELETE", issue(a)+"/links/"+l["id"].(string), bob, nil)
	c.do(404, "DELETE", issue(a)+"/links/"+l["id"].(string), bob, nil)
	c.do(400, "POST", issue(a)+"/remote-links", bob, obj{"url": "javascript:alert(1)"})
	gid := "pr-1"
	c.do(201, "POST", issue(a)+"/remote-links", bob, obj{"url": "https://example.com/pr/1", "global_id": gid})
	rl := c.do(201, "POST", issue(a)+"/remote-links", bob, obj{"url": "https://example.com/pr/1", "global_id": gid, "title": "PR 1"})["remote_links"].([]any)
	if len(rl) != 1 || rl[0].(obj)["title"] != "PR 1" {
		t.Fatalf("remote links: %v", rl)
	}

	// Viewers may comment. Restricted comments hide from everyone outside the
	// role or group, admins included.
	c.do(400, "POST", issue(a)+"/comments", bob, obj{"body": " "})
	cc := c.do(201, "POST", issue(a)+"/comments", carol, obj{"body": "looks good"})["id"].(string)
	c.do(400, "POST", issue(a)+"/comments", bob, obj{"body": "x", "visibility": obj{"type": "role", "value": "Administrator"}})
	c.do(201, "POST", issue(a)+"/comments", alice, obj{"body": "admins only", "visibility": obj{"type": "role", "value": "Administrator"}})
	group := c.do(201, "POST", base+"/groups", owner, obj{"name": "devs"})["id"].(string)
	c.do(204, "POST", base+"/groups/"+group+"/members", owner, obj{"user_id": bobID})
	c.do(201, "POST", issue(a)+"/comments", bob, obj{"body": "devs only", "visibility": obj{"type": "group", "value": "devs"}})
	count := func(tok string) int {
		t.Helper()
		return len(c.do(200, "GET", issue(a)+"/comments", tok, nil)["comments"].([]any))
	}
	if count(alice) != 2 || count(bob) != 2 || count(carol) != 1 {
		t.Fatalf("visible comments: alice %d bob %d carol %d", count(alice), count(bob), count(carol))
	}
	c.do(403, "PATCH", issue(a)+"/comments/"+cc, bob, obj{"body": "edited"})
	c.do(204, "PATCH", issue(a)+"/comments/"+cc, carol, obj{"body": "edited"})
	c.do(204, "DELETE", issue(a)+"/comments/"+cc, alice, nil) // space admin
	if count(carol) != 0 {
		t.Fatal("deleted comment still listed")
	}

	// Reporters cannot vote for their own issues; commenting made carol watch.
	c.do(400, "PUT", issue(a)+"/vote", alice, nil)
	if v := c.do(200, "PUT", issue(a)+"/vote", bob, nil); v["votes"].(float64) != 1 || v["voted"] != true {
		t.Fatalf("vote: %v", v)
	}
	if got := c.do(200, "GET", issue(a), carol, nil); got["watchers"].(float64) != 3 || got["watching"] != true || got["votes"].(float64) != 1 {
		t.Fatalf("social: %v", got)
	}
	c.do(403, "PUT", issue(a)+"/watchers?user="+carolID, bob, nil)
	c.do(200, "DELETE", issue(a)+"/watchers?user="+carolID, alice, nil)
	c.do(200, "PUT", issue(b)+"/watchers", carol, nil)

	// Attachments always download, whatever their content type.
	c.raw(403, "POST", issue(a)+"/attachments?filename=x.txt", carol, []byte("x"), nil)
	c.raw(400, "POST", issue(a)+"/attachments", bob, []byte("x"), nil)
	at := c.doH(201, "POST", issue(a)+"/attachments?filename=../evil.html", bob, []byte("<script>hi</script>"),
		map[string]string{"Content-Type": "text/html"})
	if at["filename"] != "evil.html" || at["size"].(float64) != 19 {
		t.Fatalf("attachment: %v", at)
	}
	w := c.raw(200, "GET", base+"/attachments/"+at["id"].(string), carol, nil, nil)
	if w.Body.String() != "<script>hi</script>" || w.Header().Get("Content-Type") != "application/octet-stream" ||
		!strings.HasPrefix(w.Header().Get("Content-Disposition"), "attachment") {
		t.Fatalf("download: %v %s", w.Header(), w.Body)
	}
	other, _ := c.join(owner, "acme", "dave@example.com", "member")
	c.raw(404, "GET", base+"/attachments/"+at["id"].(string), other, nil, nil) // not a member of the private space
	c.do(403, "DELETE", base+"/attachments/"+at["id"].(string), carol, nil)
	c.do(204, "DELETE", base+"/attachments/"+at["id"].(string), bob, nil)

	// Moving gives new keys to the issue and its sub-tasks; old keys still work.
	sub := c.do(201, "POST", base+"/spaces/PAY/issues", alice, obj{"title": "Part", "type": "Sub-task", "parent": a})["key"].(string)
	c.do(400, "POST", issue(sub)+"/move", alice, obj{"space": "SEC"})
	c.do(403, "POST", issue(a)+"/move", bob, obj{"space": "SEC"})
	moved := c.do(200, "POST", issue(a)+"/move", alice, obj{"space": "SEC", "version": 1})
	if moved["key"] != "SEC-2" || moved["children"].([]any)[0].(obj)["key"] != "SEC-3" {
		t.Fatalf("moved: %v", moved)
	}
	if got := c.do(200, "GET", issue(a), alice, nil); got["key"] != "SEC-2" {
		t.Fatalf("old key: %v", got["key"])
	}
	c.do(200, "GET", issue(sub), alice, nil)
	c.do(404, "GET", issue(a), bob, nil) // now in a space bob cannot see

	// Changing a space's key keeps its issue keys resolving.
	c.do(200, "PATCH", base+"/spaces/PAY", alice, obj{"key": "PMT"})
	if got := c.do(200, "GET", issue(b), bob, nil); got["key"] != "PMT-2" {
		t.Fatalf("renamed: %v", got["key"])
	}
	c.do(201, "POST", base+"/spaces/PMT/issues", bob, obj{"title": "After rename"})
}
