package api_test

import (
	"bufio"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"app/cli"
)

// TestAgentRuns has Claude Code pick up an issue over MCP and checks that the
// issue shows its live status, and that its edits and comments are marked as
// the agent's on its person's behalf.
func TestAgentRuns(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces/PAY/issues", owner, obj{"title": "Replay protection"})
	c.do(201, "POST", base+"/spaces/PAY/issues", owner, obj{"title": "Rate limits"})
	dev, devID := c.join(owner, "acme", "dev@example.com", "member")
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Member", "user_id": devID})
	tok := c.do(201, "POST", base+"/tokens", dev, obj{"name": "claude", "scopes": []string{"org:read", "spaces:read", "issues:read", "issues:write"}})["token"].(string)

	srv := httptest.NewServer(c.h)
	t.Cleanup(srv.Close)

	// The owner watches the organization's changes.
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", srv.URL+base+"/live", nil)
	req.Header.Set("Authorization", "Bearer "+owner)
	res, err := http.DefaultClient.Do(req)
	if err != nil || res.StatusCode != 200 || res.Header.Get("Content-Type") != "text/event-stream" {
		t.Fatalf("live: %v %v", res, err)
	}
	defer res.Body.Close()
	events := make(chan string, 64)
	go func() {
		sc := bufio.NewScanner(res.Body)
		for sc.Scan() {
			if data, ok := strings.CutPrefix(sc.Text(), "data: "); ok {
				events <- data
			}
		}
	}()
	waitFor := func(want string) {
		t.Helper()
		for {
			select {
			case e := <-events:
				if strings.Contains(e, want) {
					return
				}
			case <-ctx.Done():
				t.Fatalf("no live change with %s", want)
			}
		}
	}

	cl, err := cli.NewClient(srv.URL, "acme", tok)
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
	call := func(name string, args map[string]any, wantErr bool) string {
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
	run := func() obj {
		r, _ := c.do(200, "GET", base+"/issues/PAY-1/agent", owner, nil)["run"].(obj)
		return r
	}

	if run() != nil {
		t.Fatal("run before any agent")
	}
	call("set_status", map[string]any{"key": "PAY-1", "status": "done"}, true) // nothing to finish
	call("start_task", map[string]any{"key": "PAY-1"}, false)
	waitFor(`"kind":"agent"`)
	r := run()
	if r["agent"] != "claude_code" || r["status"] != "working" || r["person"].(obj)["id"] != devID || r["mine"] != false {
		t.Fatalf("started: %v", r)
	}

	call("set_status", map[string]any{"key": "PAY-1", "status": "sleeping"}, true)
	call("set_status", map[string]any{"key": "PAY-1", "status": "waiting", "note": "Need approval for the schema"}, false)
	if r := run(); r["status"] != "waiting" || r["note"] != "Need approval for the schema" {
		t.Fatalf("waiting: %v", r)
	}
	call("add_comment", map[string]any{"key": "PAY-1", "body": "Plan: nonce table."}, false)
	waitFor(`"kind":"comment"`)

	// Only the person whose agent it is may change the run.
	c.do(409, "PUT", base+"/issues/PAY-1/agent", owner, obj{"status": "stopped"})
	// One run per issue at a time.
	c.do(200, "PUT", base+"/issues/PAY-2/agent", owner, obj{"status": "working"})

	// Boards list every run that shows, keyed by issue.
	shown := map[string]string{}
	for _, r := range c.do(200, "GET", base+"/agents/runs", owner, nil)["runs"].([]any) {
		r := r.(obj)
		shown[r["key"].(string)] = r["status"].(string) + "/" + r["agent"].(string)
	}
	if shown["PAY-1"] != "waiting/claude_code" || shown["PAY-2"] != "working/agent" || len(shown) != 2 {
		t.Fatalf("shown runs: %v", shown)
	}

	comments := c.do(200, "GET", base+"/issues/PAY-1/comments", owner, nil)["comments"].([]any)
	if cm := comments[len(comments)-1].(obj); cm["agent"] != "claude_code" || cm["author"].(obj)["id"] != devID {
		t.Fatalf("comment: %v", cm)
	}

	call("transition_task", map[string]any{"key": "PAY-1", "status": "Done"}, false)
	if r := run(); r["status"] != "done" || r["finished_at"] == nil {
		t.Fatalf("done: %v", r)
	}

	hist := c.do(200, "GET", base+"/issues/PAY-1/history", owner, nil)
	var agentSteps []string
	for _, e := range hist["history"].([]any) {
		e := e.(obj)
		for _, ch := range e["changes"].([]any) {
			ch := ch.(obj)
			if e["actor"].(obj)["id"] == devID && e["agent"] != "claude_code" {
				t.Fatalf("history entry without the agent: %v", e)
			}
			if ch["field"] == "agent" {
				agentSteps = append(agentSteps, ch["to"].(string))
			}
		}
	}
	if got := strings.Join(agentSteps, " / "); got != "Working / Waiting: Need approval for the schema / Done" {
		t.Fatalf("agent history: %s", got)
	}

	// A person's own edits carry no agent.
	c.do(200, "PATCH", base+"/issues/PAY-2", owner, obj{"title": "Rate limits per key"})
	for _, e := range c.do(200, "GET", base+"/issues/PAY-2/history", owner, nil)["history"].([]any) {
		if e := e.(obj); e["agent"] != nil && e["changes"].([]any)[0].(obj)["field"] != "agent" {
			t.Fatalf("person's edit marked as an agent's: %v", e)
		}
	}
}
