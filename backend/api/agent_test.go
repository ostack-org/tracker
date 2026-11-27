package api_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"app/cli"
)

// TestAgentMCP drives the MCP server, as an agent would, against the real
// API with a scoped API token.
func TestAgentMCP(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "SEC", "name": "Secret", "access": "private"})
	c.do(201, "POST", base+"/spaces/SEC/issues", owner, obj{"title": "hidden thing"})
	agent, agentID := c.join(owner, "acme", "agent@example.com", "member")
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Member", "user_id": agentID})
	tok := c.do(201, "POST", base+"/tokens", agent, obj{"name": "agent", "scopes": []string{"org:read", "spaces:read", "issues:read", "issues:write"}})["token"].(string)

	srv := httptest.NewServer(c.h)
	t.Cleanup(srv.Close)
	cl, err := cli.NewClient(srv.URL, "acme", tok)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	st, ct := mcp.NewInMemoryTransports()
	if _, err := cli.NewServer(cl, "PAY").Connect(ctx, st, nil); err != nil {
		t.Fatal(err)
	}
	sess, err := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "0"}, nil).Connect(ctx, ct, nil)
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

	out := call("create_task", map[string]any{"title": "Replay protection", "subtasks": []string{"Nonce", "Window"}, "assign_to_me": true, "idempotency_key": "k1"}, false)
	if !strings.Contains(out, "Created PAY-1") || !strings.Contains(out, "PAY-2: Nonce") || !strings.Contains(out, "PAY-3: Window") {
		t.Fatalf("create: %s", out)
	}
	// A retried call replays instead of duplicating.
	if again := call("create_task", map[string]any{"title": "Replay protection", "subtasks": []string{"Nonce", "Window"}, "assign_to_me": true, "idempotency_key": "k1"}, false); again != out {
		t.Fatalf("replay: %s", again)
	}
	call("transition_task", map[string]any{"key": "PAY-1", "status": "Shipped"}, true)
	if out := call("transition_task", map[string]any{"key": "PAY-2", "status": "Done", "comment": "nonce stored"}, false); !strings.Contains(out, "PAY-2 is now Done") {
		t.Fatalf("transition: %s", out)
	}
	call("start_task", map[string]any{"key": "PAY-1"}, false)
	call("update_task", map[string]any{"key": "PAY-1", "priority": "High", "labels": []string{"agent"}}, false)
	call("update_task", map[string]any{"key": "PAY-1"}, true)
	call("add_comment", map[string]any{"key": "PAY-1", "body": "Using a 5 minute window."}, false)

	got := call("get_issue", map[string]any{"key": "PAY-1"}, false)
	for _, want := range []string{"Status: In Progress", "Priority: High", "Labels: agent", "PAY-2 Nonce [Done]", "5 minute window"} {
		if !strings.Contains(got, want) {
			t.Fatalf("get_issue missing %q:\n%s", want, got)
		}
	}
	if out := call("search_issues", map[string]any{"status_categories": []string{"todo", "in_progress"}, "assignees": []string{"me"}}, false); !strings.Contains(out, "PAY-1 |") || strings.Contains(out, "PAY-2 |") {
		t.Fatalf("search: %s", out)
	}
	if out := call("search_issues", map[string]any{"text": "hidden"}, false); out != "No issues match." {
		t.Fatalf("private space leaked: %s", out)
	}
	call("get_issue", map[string]any{"key": "SEC-1"}, true)

	board := c.do(201, "POST", base+"/boards", owner, obj{"name": "Flow", "space": "PAY"})
	if out := call("list_board", map[string]any{"board": "flow"}, false); !strings.Contains(out, "## In Progress (1)") || !strings.Contains(out, "PAY-1 | Replay protection") {
		t.Fatalf("board: %s", out)
	}

	res, err := sess.ReadResource(ctx, &mcp.ReadResourceParams{URI: "board://" + board["id"].(string)})
	if err != nil || !strings.Contains(res.Contents[0].Text, "Board \"Flow\"") {
		t.Fatalf("board resource: %v %v", res, err)
	}
	if _, err := sess.ReadResource(ctx, &mcp.ReadResourceParams{URI: "issue://SEC-1"}); err == nil {
		t.Fatal("hidden issue readable as a resource")
	}
	p, err := sess.GetPrompt(ctx, &mcp.GetPromptParams{Name: "workflow", Arguments: map[string]string{"task": "PAY-1"}})
	if err != nil {
		t.Fatal(err)
	}
	text := p.Messages[0].Content.(*mcp.TextContent).Text
	if !strings.Contains(text, "PAY (Payments)") || strings.Contains(text, "SEC") || !strings.Contains(text, "Your current task:\nPAY-1") {
		t.Fatalf("prompt: %s", text)
	}
}

// bearer adds an API token to every request, as a hosted agent's MCP client does.
type bearer struct{ token string }

func (b bearer) RoundTrip(r *http.Request) (*http.Response, error) {
	r = r.Clone(r.Context())
	r.Header.Set("Authorization", "Bearer "+b.token)
	return http.DefaultTransport.RoundTrip(r)
}

// TestRemoteMCP drives the MCP server over Streamable HTTP, as a hosted agent
// would, and checks that it is bound by the caller's token.
func TestRemoteMCP(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "other", "name": "Other"})
	const base = "/v1/orgs/acme"
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "PAY", "name": "Payments"})
	c.do(201, "POST", base+"/spaces", owner, obj{"key": "SEC", "name": "Secret", "access": "private"})
	c.do(201, "POST", base+"/spaces/SEC/issues", owner, obj{"title": "hidden thing"})
	agent, agentID := c.join(owner, "acme", "agent@example.com", "member")
	c.do(201, "POST", base+"/spaces/PAY/members", owner, obj{"role": "Member", "user_id": agentID})
	scopes := []string{"org:read", "spaces:read", "issues:read", "issues:write"}
	tok := c.do(201, "POST", base+"/tokens", agent, obj{"name": "agent", "scopes": scopes})["token"].(string)
	readOnly := c.do(201, "POST", base+"/tokens", agent, obj{"name": "ro", "scopes": []string{"org:read"}})["token"].(string)

	srv := httptest.NewServer(c.h)
	t.Cleanup(srv.Close)
	ctx := context.Background()
	connect := func(path, token string) (*mcp.ClientSession, error) {
		tr := &mcp.StreamableClientTransport{Endpoint: srv.URL + path, MaxRetries: -1,
			HTTPClient: &http.Client{Transport: bearer{token}}}
		return mcp.NewClient(&mcp.Implementation{Name: "test", Version: "0"}, nil).Connect(ctx, tr, nil)
	}

	// Without a valid token, for another organization, or without issues:read,
	// the server refuses before any MCP traffic.
	for _, bad := range []struct{ path, token string }{
		{base + "/mcp", ""}, {base + "/mcp", "nope"}, {"/v1/orgs/other/mcp", tok}, {base + "/mcp", readOnly},
	} {
		if s, err := connect(bad.path, bad.token); err == nil {
			_ = s.Close()
			t.Fatalf("connected to %s with token %q", bad.path, bad.token)
		}
	}

	sess, err := connect(base+"/mcp?space=PAY", tok)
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

	// The default space comes from the URL.
	if out := call("create_task", map[string]any{"title": "Remote work", "subtasks": []string{"Step"}}, false); !strings.Contains(out, "Created PAY-1") {
		t.Fatalf("create: %s", out)
	}
	if out := call("transition_task", map[string]any{"key": "PAY-1", "status": "In Progress"}, false); !strings.Contains(out, "PAY-1 is now In Progress") {
		t.Fatalf("transition: %s", out)
	}
	if out := call("search_issues", map[string]any{"text": "hidden"}, false); out != "No issues match." {
		t.Fatalf("private space leaked: %s", out)
	}
	call("get_issue", map[string]any{"key": "SEC-1"}, true)
	if _, err := sess.ReadResource(ctx, &mcp.ReadResourceParams{URI: "issue://PAY-1"}); err != nil {
		t.Fatalf("issue resource: %v", err)
	}
	p, err := sess.GetPrompt(ctx, &mcp.GetPromptParams{Name: "workflow"})
	if err != nil || strings.Contains(p.Messages[0].Content.(*mcp.TextContent).Text, "SEC") {
		t.Fatalf("prompt: %v %v", p, err)
	}
}
