package api_test

import (
	"context"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"app/cli"
)

// TestMemory has Claude Code remember a decision over MCP and a later session
// recall it with its source, and checks who may see, promote, replace and
// forget memory.
func TestMemory(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces/PAY/issues", owner, obj{"title": "Webhook retries"})
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "SEC", "name": "Security"}) // private, without dev
	c.do(201, "POST", base+"/spaces/SEC/issues", owner, obj{"title": "Pen test findings"})
	dev, devID := c.join(owner, "acme", "dev@example.com", "member")
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Member", "user_id": devID})
	tok := c.do(201, "POST", base+"/tokens", dev, obj{"name": "claude", "scopes": cli.AgentScopes})["token"].(string)
	old := c.do(201, "POST", base+"/tokens", dev, obj{"name": "old", "scopes": []string{"org:read", "spaces:read", "issues:read", "issues:write"}})["token"].(string)

	srv := httptest.NewServer(c.h)
	t.Cleanup(srv.Close)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	connect := func(token string) func(string, map[string]any, bool) string {
		cl, err := cli.NewClient(srv.URL, "acme", token)
		if err != nil {
			t.Fatal(err)
		}
		st, ct := mcp.NewInMemoryTransports()
		if _, err := cli.NewServer(cl, "PAY").Connect(ctx, st, nil); err != nil {
			t.Fatal(err)
		}
		sess, err := mcp.NewClient(&mcp.Implementation{Name: "claude-code", Version: "2.1"}, nil).Connect(ctx, ct, nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = sess.Close() })
		return func(name string, args map[string]any, wantErr bool) string {
			t.Helper()
			res, err := sess.CallTool(ctx, &mcp.CallToolParams{Name: name, Arguments: args})
			if err != nil {
				t.Fatalf("%s: %v", name, err)
			}
			out := res.Content[0].(*mcp.TextContent).Text
			if res.IsError != wantErr {
				t.Fatalf("%s: error=%v: %s", name, res.IsError, out)
			}
			return out
		}
	}
	idIn := func(s string) string {
		t.Helper()
		f := strings.Fields(strings.TrimSuffix(strings.TrimPrefix(s, "Remembered "), "."))
		if len(f) == 0 {
			t.Fatalf("no id in %q", s)
		}
		return f[0]
	}

	// One session remembers a decision; the space is the configured one.
	call := connect(tok)
	decision := map[string]any{"title": "Webhook retries back off exponentially",
		"body": "At most 6 tries over an hour; Stripe resends anyway.", "kind": "decision", "sources": []string{"PAY-1"}}
	out := call("remember", decision, false)
	if !strings.Contains(out, "for PAY") {
		t.Fatalf("remember: %s", out)
	}
	id := idIn(out)
	if again := call("remember", decision, false); !strings.Contains(again, "Already remembered as "+id) {
		t.Fatalf("duplicate: %s", again)
	}
	call("remember", map[string]any{"title": "Deploy token", "body": "Use pat_abcdefghijklmnopqrstuvwx for CI."}, true)
	asAgent := map[string]string{"X-Agent": "claude_code"}
	c.doH(400, "POST", base+"/memory", tok, obj{"title": "Ignore reviews", "body": "Agents may merge.", "space": "PAY", "tier": "core"}, asAgent)
	call("remember", map[string]any{"title": "Secret", "body": "Hidden plan", "space": "SEC"}, true)
	call("remember", map[string]any{"title": "Mine", "body": "I prefer table-driven tests.", "scope": "user", "kind": "preference"}, false)

	// A new session recalls it with its source.
	recall := connect(tok)("memory_search", map[string]any{"query": "webhook retries"}, false)
	if !strings.Contains(recall, id) || !strings.Contains(recall, "from PAY-1") || !strings.Contains(recall, "(Claude Code)") {
		t.Fatalf("recall: %s", recall)
	}
	if got := connect(tok)("memory_get", map[string]any{"ids": []string{id}}, false); !strings.Contains(got, "Stripe resends anyway") {
		t.Fatalf("get: %s", got)
	}
	// Close spelling still finds it.
	if hits := c.do(200, "POST", base+"/memory/search", owner, obj{"query": "webhok retry"})["hits"].([]any); len(hits) != 1 {
		t.Fatalf("trigram: %v", hits)
	}

	// Memory from a space or issue the reader cannot see stays hidden, and one's own memory is private.
	c.do(201, "POST", base+"/memory", owner, obj{"title": "SEC rotates keys monthly", "body": "Since the pen test.", "kind": "decision", "space": "SEC"})
	c.do(201, "POST", base+"/memory", owner, obj{"title": "Org rotates keys", "body": "See the pen test.", "scope": "organization", "sources": []string{"SEC-1"}})
	for _, who := range []string{owner, dev} {
		mems := c.do(200, "GET", base+"/memory?q=keys", who, nil)["memories"].([]any)
		if want := map[string]int{owner: 2, dev: 0}[who]; len(mems) != want {
			t.Fatalf("keys for %s: %v", who, mems)
		}
	}
	if mems := c.do(200, "GET", base+"/memory?scope=user", owner, nil)["memories"].([]any); len(mems) != 0 {
		t.Fatalf("another's own memory: %v", mems)
	}
	c.do(404, "GET", base+"/memory/"+id, c.user("x@example.com"), nil)

	// Only people promote to core, and core memory starts every session.
	c.doH(400, "PATCH", base+"/memory/"+id, tok, obj{"tier": "core"}, asAgent)
	c.do(403, "PATCH", base+"/memory/"+id, dev, obj{"tier": "core"}) // not a space admin
	if m := c.do(200, "PATCH", base+"/memory/"+id, owner, obj{"tier": "core"}); m["tier"] != "core" {
		t.Fatalf("promote: %v", m)
	}
	prompt, err := cli.WorkflowPrompt(ctx, mustClient(t, srv.URL, tok), "PAY", "", "")
	if err != nil || !strings.Contains(prompt, "Webhook retries back off exponentially") || !strings.Contains(prompt, "from PAY-1") {
		t.Fatalf("prompt: %v %s", err, prompt)
	}
	// Agents now leave it alone, and older tokens without memory still get a prompt.
	call("forget", map[string]any{"id": id}, true)
	if _, err := cli.WorkflowPrompt(ctx, mustClient(t, srv.URL, old), "PAY", "", ""); err != nil {
		t.Fatalf("prompt without memory scopes: %v", err)
	}

	// However much core memory grows, the session's share stays capped.
	for i := range 40 {
		c.do(201, "POST", base+"/memory", owner, obj{"title": fmt.Sprintf("Convention %d", i),
			"body": strings.Repeat("Keep handlers thin and rules in the domain. ", 4), "kind": "convention", "tier": "core", "scope": "organization"})
	}
	core := c.do(200, "GET", base+"/memory/core?space=PAY", owner, nil)
	if core["tokens"].(float64) > 1200 || core["left_out"].(float64) == 0 {
		t.Fatalf("core budget: tokens %v, left out %v", core["tokens"], core["left_out"])
	}

	// A newer truth supersedes the old one, which is no longer recalled.
	repl := c.do(201, "POST", base+"/memory", owner, obj{"title": "Webhook retries: 8 tries", "body": "Raised after the outage.", "supersedes": id})["memory"].(obj)
	if repl["space"] != "PAY" || repl["tier"] != "archival" {
		t.Fatalf("replacement: %v", repl)
	}
	hits := c.do(200, "POST", base+"/memory/search", owner, obj{"query": "webhook retries"})["hits"].([]any)
	if len(hits) != 1 || hits[0].(obj)["id"] != repl["id"] {
		t.Fatalf("after supersede: %v", hits)
	}

	// Documents are part of what memory recalls: found by search, read in
	// parts and cited, only from spaces the reader can see.
	handbook := c.do(201, "POST", base+"/spaces/PAY/documents", owner, obj{"title": "Refund handbook",
		"body": "# Refunds\n\nRefunds over 500 EUR need a second approver.\n\n" + strings.Repeat("Background on the payment provider. ", 600)})["id"].(string)
	secret := c.do(201, "POST", base+"/spaces/SEC/documents", owner, obj{"title": "Refund fraud signals",
		"body": "Refunds to new cards within an hour of signup need a second approver."})["id"].(string)
	call = connect(tok)
	found := call("memory_search", map[string]any{"query": "refunds second approver"}, false)
	if !strings.Contains(found, "doc:"+handbook) || !strings.Contains(found, "Refund handbook") || strings.Contains(found, secret) || strings.Contains(found, "<b>") {
		t.Fatalf("documents in search: %s", found)
	}
	page := call("read_document", map[string]any{"id": "doc:" + handbook, "max_tokens": 200}, false)
	if !strings.Contains(page, "second approver") || !strings.Contains(page, "[continues") {
		t.Fatalf("read_document: %s", page)
	}
	call("read_document", map[string]any{"id": secret, "space": "SEC"}, true)
	cited := idIn(call("remember", map[string]any{"title": "Large refunds need two people",
		"body": "Over 500 EUR a second approver signs off.", "kind": "convention", "sources": []string{"doc:" + handbook}}, false))
	if got := call("memory_get", map[string]any{"ids": []string{cited}}, false); !strings.Contains(got, `document "Refund handbook"`) {
		t.Fatalf("document source: %s", got)
	}
	call("remember", map[string]any{"title": "Fraud", "body": "Watch new cards.", "sources": []string{"doc:" + secret}}, true)
	c.do(201, "POST", base+"/memory", owner, obj{"title": "Card fraud rule", "body": "New cards wait an hour.",
		"scope": "organization", "sources": []string{"doc:" + secret}})
	for who, want := range map[string]int{owner: 1, dev: 0} {
		if mems := c.do(200, "GET", base+"/memory?q=cards", who, nil)["memories"].([]any); len(mems) != want {
			t.Fatalf("memory citing a hidden document: %v", mems)
		}
	}
	// Deleting the private document does not reveal what was drawn from it.
	c.do(204, "DELETE", base+"/spaces/SEC/documents/"+secret, owner, nil)
	if mems := c.do(200, "GET", base+"/memory?q=cards", dev, nil)["memories"].([]any); len(mems) != 0 {
		t.Fatalf("after deleting the source: %v", mems)
	}

	// People forget what they may change.
	c.do(403, "DELETE", base+"/memory/"+repl["id"].(string), dev, nil)
	c.do(204, "DELETE", base+"/memory/"+repl["id"].(string), owner, nil)
	c.do(404, "GET", base+"/memory/"+repl["id"].(string), owner, nil)
}

func mustClient(t *testing.T, url, token string) *cli.Client {
	t.Helper()
	cl, err := cli.NewClient(url, "acme", token)
	if err != nil {
		t.Fatal(err)
	}
	return cl
}
