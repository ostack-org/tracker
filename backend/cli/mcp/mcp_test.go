package mcp_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"app/cli/mcp"
	"app/cli/mcp/mcptest"
)

type echoArgs struct {
	Text  string `json:"text" jsonschema:"what to say back"`
	Times int    `json:"times,omitempty"`
}

// newServer is a server with one of everything.
func newServer(opts *mcp.ServerOptions) *mcp.Server {
	s := mcp.NewServer(&mcp.Implementation{Name: "tasks", Version: "1.2.3"}, opts)
	mcp.AddTool(s, &mcp.Tool{Name: "echo", Description: "Say it back."},
		func(_ context.Context, _ *mcp.CallToolRequest, in echoArgs) (*mcp.CallToolResult, any, error) {
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: strings.Repeat(in.Text, max(in.Times, 1))}}}, nil, nil
		})
	mcp.AddTool(s, &mcp.Tool{Name: "fail"},
		func(context.Context, *mcp.CallToolRequest, struct{}) (*mcp.CallToolResult, any, error) {
			return nil, nil, errors.New("it broke")
		})
	mcp.AddTool(s, &mcp.Tool{Name: "silent"},
		func(context.Context, *mcp.CallToolRequest, struct{}) (*mcp.CallToolResult, any, error) {
			return nil, nil, nil
		})
	s.AddResourceTemplate(&mcp.ResourceTemplate{Name: "issue", URITemplate: "issue://{key}", MIMEType: "text/markdown", Description: "An issue."},
		func(_ context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
			if req.Params.URI == "issue://GONE-1" {
				return nil, mcp.ResourceNotFoundError(req.Params.URI)
			}
			if req.Params.URI == "issue://BAD-1" {
				return nil, errors.New("database down")
			}
			return &mcp.ReadResourceResult{Contents: []*mcp.ResourceContents{{URI: req.Params.URI, MIMEType: "text/markdown", Text: "# " + req.Params.URI}}}, nil
		})
	s.AddPrompt(&mcp.Prompt{Name: "hello", Description: "Greets.", Arguments: []*mcp.PromptArgument{{Name: "who"}}},
		func(_ context.Context, req *mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
			return &mcp.GetPromptResult{Messages: []*mcp.PromptMessage{{Role: "user", Content: &mcp.TextContent{Text: "hello " + req.Params.Arguments["who"]}}}}, nil
		})
	return s
}

// exchange sends raw lines to a served server and returns what it wrote.
func exchange(t *testing.T, s *mcp.Server, lines ...string) []string {
	t.Helper()
	var out bytes.Buffer
	in := strings.NewReader(strings.Join(lines, "\n") + "\n")
	if err := s.Serve(context.Background(), in, &out); err != nil {
		t.Fatal(err)
	}
	var replies []string
	for _, l := range strings.Split(strings.TrimSpace(out.String()), "\n") {
		if l != "" {
			replies = append(replies, l)
		}
	}
	return replies
}

func decode(t *testing.T, s string) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal([]byte(s), &m); err != nil {
		t.Fatalf("%q: %v", s, err)
	}
	return m
}

func TestInitialize(t *testing.T) {
	s := newServer(&mcp.ServerOptions{Instructions: "Be kind."})
	for version, want := range map[string]string{
		"2025-06-18": "2025-06-18", "2024-11-05": "2024-11-05", "2025-11-25": "2025-11-25",
		"2026-07-28": "2025-11-25", "1999-01-01": "2025-11-25", "": "2025-11-25",
	} {
		out := exchange(t, s, fmt.Sprintf(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":%q,"clientInfo":{"name":"c","version":"1"}}}`, version))
		res := decode(t, out[0])["result"].(map[string]any)
		if res["protocolVersion"] != want {
			t.Errorf("client %q: got %v, want %v", version, res["protocolVersion"], want)
		}
		if res["instructions"] != "Be kind." || res["serverInfo"].(map[string]any)["name"] != "tasks" {
			t.Errorf("result: %v", res)
		}
		caps := res["capabilities"].(map[string]any)
		for _, c := range []string{"tools", "resources", "prompts"} {
			if caps[c] == nil {
				t.Errorf("no %s capability", c)
			}
		}
	}
}

func TestToolsList(t *testing.T) {
	out := exchange(t, newServer(nil), `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`)
	tools := decode(t, out[0])["result"].(map[string]any)["tools"].([]any)
	if len(tools) != 3 {
		t.Fatalf("%d tools", len(tools))
	}
	echo := tools[0].(map[string]any)
	schema, _ := json.Marshal(echo["inputSchema"])
	if echo["name"] != "echo" || echo["description"] != "Say it back." ||
		string(schema) != `{"additionalProperties":false,"properties":{"text":{"description":"what to say back","type":"string"},"times":{"type":"integer"}},"required":["text"],"type":"object"}` {
		t.Fatalf("echo: %v", echo)
	}
}

func TestToolCalls(t *testing.T) {
	sess := mcptest.Pipe(t, newServer(nil), "test")
	ctx := context.Background()
	for name, c := range map[string]struct {
		tool    string
		args    map[string]any
		want    string
		isError bool
	}{
		"works":              {"echo", map[string]any{"text": "ab", "times": 2}, "abab", false},
		"a failing tool":     {"fail", nil, "it broke", true},
		"a missing argument": {"echo", map[string]any{}, "invalid arguments: missing text", true},
		"a null argument":    {"echo", map[string]any{"text": nil}, "invalid arguments: missing text", true},
		"an unknown field":   {"echo", map[string]any{"text": "x", "loud": true}, `unknown field "loud"`, true},
		"a wrong type":       {"echo", map[string]any{"text": 5}, "cannot unmarshal number", true},
	} {
		res, err := sess.CallTool(ctx, c.tool, c.args)
		if err != nil || res.IsError != c.isError || !strings.Contains(res.Text, c.want) {
			t.Errorf("%s: got %+v, %v", name, res, err)
		}
	}
	// A tool that returns nothing still answers with a (empty) content list.
	raw, err := sess.Call(ctx, "tools/call", map[string]any{"name": "silent"})
	if err != nil || string(raw) != `{"content":[]}` {
		t.Errorf("silent: %s %v", raw, err)
	}
}

func TestProtocolErrors(t *testing.T) {
	s := newServer(nil)
	for name, c := range map[string]struct {
		line string
		code int
	}{
		"unknown tool":      {`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"nope"}}`, mcp.CodeInvalidParams},
		"unknown method":    {`{"jsonrpc":"2.0","id":1,"method":"nope"}`, mcp.CodeMethodNotFound},
		"discover":          {`{"jsonrpc":"2.0","id":1,"method":"server/discover"}`, mcp.CodeMethodNotFound},
		"bad params":        {`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":[1]}`, mcp.CodeInvalidParams},
		"unknown prompt":    {`{"jsonrpc":"2.0","id":1,"method":"prompts/get","params":{"name":"nope"}}`, mcp.CodeInvalidParams},
		"unknown resource":  {`{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"nope://x"}}`, mcp.CodeResourceNotFound},
		"missing resource":  {`{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"issue://GONE-1"}}`, mcp.CodeResourceNotFound},
		"a failing handler": {`{"jsonrpc":"2.0","id":1,"method":"resources/read","params":{"uri":"issue://BAD-1"}}`, mcp.CodeInternalError},
		"not json":          {`{"jsonrpc":`, mcp.CodeParseError},
		"wrong version":     {`{"jsonrpc":"1.0","id":1,"method":"ping"}`, mcp.CodeInvalidRequest},
		"empty batch":       {`[]`, mcp.CodeInvalidRequest},
	} {
		out := exchange(t, s, c.line)
		if len(out) != 1 {
			t.Errorf("%s: %d replies", name, len(out))
			continue
		}
		e, _ := decode(t, out[0])["error"].(map[string]any)
		if e == nil || int(e["code"].(float64)) != c.code {
			t.Errorf("%s: got %s, want code %d", name, out[0], c.code)
		}
	}
	// The id is echoed, whatever its type.
	for _, id := range []string{`7`, `"abc"`} {
		out := exchange(t, s, `{"jsonrpc":"2.0","id":`+id+`,"method":"ping"}`)
		if out[0] != `{"jsonrpc":"2.0","id":`+id+`,"result":{}}` {
			t.Errorf("ping %s: %s", id, out[0])
		}
	}
}

func TestResourcesAndPrompts(t *testing.T) {
	sess := mcptest.Pipe(t, newServer(nil), "test")
	ctx := context.Background()
	if text, err := sess.ReadResource(ctx, "issue://PAY-1"); err != nil || text != "# issue://PAY-1" {
		t.Fatalf("%q %v", text, err)
	}
	if text, err := sess.GetPrompt(ctx, "hello", map[string]string{"who": "you"}); err != nil || text != "hello you" {
		t.Fatalf("%q %v", text, err)
	}
	raw, _ := sess.Call(ctx, "resources/templates/list", nil)
	if !strings.Contains(string(raw), `"uriTemplate":"issue://{key}"`) || !strings.Contains(string(raw), `"mimeType":"text/markdown"`) {
		t.Fatalf("templates: %s", raw)
	}
	raw, _ = sess.Call(ctx, "prompts/list", nil)
	if !strings.Contains(string(raw), `"name":"hello"`) || !strings.Contains(string(raw), `"arguments":[{"name":"who"}]`) {
		t.Fatalf("prompts: %s", raw)
	}
	if raw, _ = sess.Call(ctx, "resources/list", nil); string(raw) != `{"resources":[]}` {
		t.Fatalf("resources: %s", raw)
	}
}

func TestNotificationsGetNoReply(t *testing.T) {
	out := exchange(t, newServer(nil),
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","method":"nope"}`,
		`{"jsonrpc":"2.0","id":1,"result":{}}`, // a reply to nothing we asked
	)
	if len(out) != 0 {
		t.Fatalf("got %v", out)
	}
}

func TestBatch(t *testing.T) {
	out := exchange(t, newServer(nil), `[{"jsonrpc":"2.0","id":1,"method":"ping"},{"jsonrpc":"2.0","method":"notifications/initialized"},{"jsonrpc":"2.0","id":2,"method":"nope"}]`)
	var replies []map[string]any
	if err := json.Unmarshal([]byte(out[0]), &replies); err != nil || len(replies) != 2 {
		t.Fatalf("%s %v", out[0], err)
	}
	if replies[0]["result"] == nil || replies[1]["error"] == nil {
		t.Fatalf("%v", replies)
	}
	if out := exchange(t, newServer(nil), `[{"jsonrpc":"2.0","method":"notifications/initialized"}]`); len(out) != 0 {
		t.Fatalf("a batch of notifications answered: %v", out)
	}
}

func TestOnRequestSeesTheClient(t *testing.T) {
	type key struct{}
	var seen []string
	s := mcp.NewServer(&mcp.Implementation{Name: "tasks", Version: "1"}, &mcp.ServerOptions{
		OnRequest: func(ctx context.Context, method string, client *mcp.Implementation) context.Context {
			name := "nobody"
			if client != nil {
				name = client.Name
			}
			seen = append(seen, method+":"+name)
			return context.WithValue(ctx, key{}, name)
		},
	})
	mcp.AddTool(s, &mcp.Tool{Name: "who"}, func(ctx context.Context, _ *mcp.CallToolRequest, _ struct{}) (*mcp.CallToolResult, any, error) {
		return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: ctx.Value(key{}).(string)}}}, nil, nil
	})
	sess := mcptest.Pipe(t, s, "claude-code")
	res, err := sess.CallTool(context.Background(), "who", nil)
	if err != nil || res.Text != "claude-code" {
		t.Fatalf("%+v %v", res, err)
	}
	if want := []string{"initialize:nobody", "tools/call:claude-code"}; fmt.Sprint(seen) != fmt.Sprint(want) {
		t.Fatalf("saw %v, want %v", seen, want)
	}
}

func TestServeAnswersWhileACallIsRunning(t *testing.T) {
	release := make(chan struct{})
	s := mcp.NewServer(&mcp.Implementation{Name: "tasks", Version: "1"}, nil)
	mcp.AddTool(s, &mcp.Tool{Name: "slow"}, func(ctx context.Context, _ *mcp.CallToolRequest, _ struct{}) (*mcp.CallToolResult, any, error) {
		select {
		case <-release:
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: "finished"}}}, nil, nil
		case <-ctx.Done():
			return nil, nil, errors.New("cancelled")
		}
	})
	inR, inW := io.Pipe()
	outR, outW := io.Pipe()
	done := make(chan error, 1)
	go func() { done <- s.Serve(context.Background(), inR, outW); outW.Close() }()
	write := func(line string) { fmt.Fprintln(inW, line) }
	lines := make(chan string, 10)
	go func() {
		buf := make([]byte, 0, 4096)
		one := make([]byte, 1)
		for {
			n, err := outR.Read(one)
			if n == 1 {
				if one[0] == '\n' {
					lines <- string(buf)
					buf = buf[:0]
				} else {
					buf = append(buf, one[0])
				}
			}
			if err != nil {
				close(lines)
				return
			}
		}
	}()
	next := func() string {
		select {
		case l := <-lines:
			return l
		case <-time.After(5 * time.Second):
			t.Fatal("no reply")
			return ""
		}
	}

	write(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"slow"}}`)
	write(`{"jsonrpc":"2.0","id":2,"method":"ping"}`)
	if got := next(); !strings.Contains(got, `"id":2`) {
		t.Fatalf("ping waited for the slow call: %s", got)
	}
	close(release)
	if got := next(); !strings.Contains(got, "finished") {
		t.Fatalf("got %s", got)
	}

	// A cancelled request stops its handler.
	release = make(chan struct{})
	write(`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"slow"}}`)
	time.Sleep(50 * time.Millisecond)
	write(`{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":3}}`)
	if got := next(); !strings.Contains(got, "cancelled") {
		t.Fatalf("got %s", got)
	}

	inW.Close()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Serve did not return when the client closed")
	}
}

func TestServeWaitsForCallsInFlightAtEOF(t *testing.T) {
	s := newServer(nil)
	out := exchange(t, s, `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"echo","arguments":{"text":"x"}}}`)
	if len(out) != 1 || !strings.Contains(out[0], `"text":"x"`) {
		t.Fatalf("a call at the end of input was lost: %v", out)
	}
}

func TestHTTP(t *testing.T) {
	var built atomic.Int32
	srv := httptest.NewServer(mcp.Handler(func(r *http.Request) *mcp.Server {
		built.Add(1)
		return newServer(nil)
	}))
	t.Cleanup(srv.Close)

	post := func(body string, header ...string) (*http.Response, string) {
		t.Helper()
		req, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(body))
		for i := 0; i+1 < len(header); i += 2 {
			req.Header.Set(header[i], header[i+1])
		}
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res, string(b)
	}

	res, body := post(`{"jsonrpc":"2.0","id":1,"method":"ping"}`)
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "application/json" || body != `{"jsonrpc":"2.0","id":1,"result":{}}` {
		t.Fatalf("%d %s %s", res.StatusCode, res.Header.Get("Content-Type"), body)
	}
	if res, body := post(`{"jsonrpc":"2.0","method":"notifications/initialized"}`); res.StatusCode != http.StatusAccepted || body != "" {
		t.Fatalf("notification: %d %q", res.StatusCode, body)
	}
	if res, _ := post(`{"jsonrpc":"2.0","id":1,"method":"ping"}`, "MCP-Protocol-Version", "2025-06-18"); res.StatusCode != 200 {
		t.Fatalf("a known protocol version: %d", res.StatusCode)
	}
	if res, _ := post(`{"jsonrpc":"2.0","id":1,"method":"ping"}`, "MCP-Protocol-Version", "1999-01-01"); res.StatusCode != http.StatusBadRequest {
		t.Fatalf("an unknown protocol version: %d", res.StatusCode)
	}
	if res, body := post(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"echo","arguments":{"text":"hi"}}}`); res.StatusCode != 200 || !strings.Contains(body, `"text":"hi"`) {
		t.Fatalf("tool: %d %s", res.StatusCode, body)
	}
	// One server for each request that got that far; the refused one built none.
	if got := built.Load(); got != 4 {
		t.Errorf("a server was built %d times for 4 requests", got)
	}

	for _, method := range []string{http.MethodGet, http.MethodDelete, http.MethodPut} {
		req, _ := http.NewRequest(method, srv.URL, nil)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != http.StatusMethodNotAllowed || res.Header.Get("Allow") != "POST" {
			t.Errorf("%s: %d allow %q", method, res.StatusCode, res.Header.Get("Allow"))
		}
	}

	big := `{"jsonrpc":"2.0","id":1,"method":"ping","params":{"pad":"` + strings.Repeat("x", 5<<20) + `"}}`
	if res, _ := post(big); res.StatusCode != http.StatusRequestEntityTooLarge {
		t.Errorf("a 5 MB request: %d", res.StatusCode)
	}
}

func TestDuplicateToolNamesPanic(t *testing.T) {
	defer func() {
		if recover() == nil {
			t.Fatal("registering a name twice was accepted")
		}
	}()
	s := newServer(nil)
	mcp.AddTool(s, &mcp.Tool{Name: "echo"}, func(context.Context, *mcp.CallToolRequest, struct{}) (*mcp.CallToolResult, any, error) {
		return nil, nil, nil
	})
}
