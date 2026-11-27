package api_test

import "testing"

func TestDocuments(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	alice, _ := c.join(owner, "acme", "alice@example.com", "member")
	viewer, viewerID := c.join(owner, "acme", "vic@example.com", "member")
	carol, _ := c.join(owner, "acme", "carol@example.com", "member")
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", alice, obj{"key": "WEB", "name": "Web"})
	c.do(201, "POST", base+"/spaces/PAY/members", alice, obj{"role": "Viewer", "user_id": viewerID})
	docs := base + "/spaces/PAY/documents"

	// The tab is off until turned on or until something is created.
	if v, ok := c.do(200, "GET", base+"/spaces/PAY", alice, nil)["documents_tab"]; ok && v == true {
		t.Fatal("tab on by default")
	}
	c.do(204, "PUT", base+"/spaces/PAY/documents-tab", alice, obj{"enabled": true})
	if c.do(200, "GET", base+"/spaces/PAY", alice, nil)["documents_tab"] != true {
		t.Fatal("tab not on")
	}
	c.do(204, "PUT", base+"/spaces/PAY/documents-tab", alice, obj{"enabled": false})

	g := c.do(201, "POST", base+"/spaces/PAY/document-groups", alice, obj{"name": "Specs"})
	gid := g["id"].(string)
	if c.do(200, "GET", base+"/spaces/PAY", alice, nil)["documents_tab"] != true {
		t.Fatal("creating a group should show the tab")
	}
	c.do(400, "POST", base+"/spaces/PAY/document-groups", alice, obj{"name": " "})
	d := c.do(201, "POST", docs, alice, obj{"title": "Checkout", "body": "# Hi\n\n- a", "group_id": gid})
	did := d["id"].(string)
	loose := c.do(201, "POST", docs, alice, obj{"title": "Notes"})["id"].(string)
	if d["group_id"] != gid || d["version"].(float64) != 1 || d["body"] != "# Hi\n\n- a" {
		t.Fatalf("created: %v", d)
	}

	// A group from another space is refused.
	wg := c.do(201, "POST", base+"/spaces/WEB/document-groups", alice, obj{"name": "Other"})["id"].(string)
	c.do(400, "PATCH", docs+"/"+did, alice, obj{"group_id": wg})

	// Versions guard concurrent edits; omitting it writes the latest.
	up := c.do(200, "PATCH", docs+"/"+did, alice, obj{"version": 1, "body": "changed"})
	if up["version"].(float64) != 2 || up["body"] != "changed" || up["title"] != "Checkout" {
		t.Fatalf("updated: %v", up)
	}
	c.do(409, "PATCH", docs+"/"+did, alice, obj{"version": 1, "title": "x"})
	c.do(200, "PATCH", docs+"/"+did, alice, obj{"title": "Checkout v2"})

	// Viewers read but don't write; outsiders of a private space see nothing.
	if tree := c.do(200, "GET", docs, viewer, nil); len(tree["groups"].([]any)) != 1 || len(tree["documents"].([]any)) != 2 {
		t.Fatalf("tree: %v", tree)
	}
	c.do(403, "PATCH", docs+"/"+did, viewer, obj{"title": "x"})
	c.do(403, "POST", docs, viewer, obj{"title": "x"})
	c.do(403, "GET", docs, carol, nil)
	c.do(403, "GET", docs+"/"+did, carol, nil)

	// Deleting a group keeps its documents, ungrouped.
	c.do(204, "DELETE", base+"/spaces/PAY/document-groups/"+gid, alice, nil)
	if got := c.do(200, "GET", docs+"/"+did, alice, nil); got["group_id"] != nil {
		t.Fatalf("after group delete: %v", got["group_id"])
	}
	c.do(204, "DELETE", docs+"/"+loose, alice, nil)
	c.do(404, "GET", docs+"/"+loose, alice, nil)
	c.do(404, "GET", base+"/spaces/WEB/documents/"+did, alice, nil) // wrong space
}
