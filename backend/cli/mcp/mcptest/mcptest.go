// Package mcptest is a small MCP client for tests: it connects to a Server the
// way an agent does, over a pipe or over HTTP.
package mcptest

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"testing"

	"app/cli/mcp"
)

// Session is a connected client.
type Session struct {
	mu     sync.Mutex
	nextID int
	send   func(ctx context.Context, request []byte) ([]byte, error)
}

// Pipe connects to s over in-memory streams, as `tm mcp` does over stdio.
func Pipe(t testing.TB, s *mcp.Server, name string) *Session {
	t.Helper()
	clientIn, serverOut := io.Pipe()
	serverIn, clientOut := io.Pipe()
	done := make(chan error, 1)
	go func() { done <- s.Serve(context.Background(), serverIn, serverOut); serverOut.Close() }()
	t.Cleanup(func() {
		clientOut.Close()
		if err := <-done; err != nil {
			t.Errorf("server: %v", err)
		}
	})
	r := bufio.NewReader(clientIn)
	sess := &Session{send: func(ctx context.Context, request []byte) ([]byte, error) {
		if _, err := clientOut.Write(append(request, '\n')); err != nil {
			return nil, err
		}
		if !bytes.Contains(request, []byte(`"id"`)) {
			return nil, nil
		}
		return r.ReadBytes('\n')
	}}
	if err := sess.initialize(name); err != nil {
		t.Fatal(err)
	}
	return sess
}

// HTTP connects to a Streamable HTTP endpoint with client, which may add
// credentials. It fails if the server refuses the first request.
func HTTP(url string, client *http.Client, name string) (*Session, error) {
	sess := &Session{send: func(ctx context.Context, request []byte) ([]byte, error) {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(request))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json, text/event-stream")
		res, err := client.Do(req)
		if err != nil {
			return nil, err
		}
		defer res.Body.Close()
		body, _ := io.ReadAll(res.Body)
		if res.StatusCode >= 300 && res.StatusCode != http.StatusAccepted {
			return nil, fmt.Errorf("%s: %s", res.Status, bytes.TrimSpace(body))
		}
		return body, nil
	}}
	return sess, sess.initialize(name)
}

func (s *Session) initialize(name string) error {
	if _, err := s.Call(context.Background(), "initialize", map[string]any{
		"protocolVersion": "2025-11-25", "capabilities": map[string]any{},
		"clientInfo": map[string]string{"name": name, "version": "0"},
	}); err != nil {
		return err
	}
	_, err := s.send(context.Background(), []byte(`{"jsonrpc":"2.0","method":"notifications/initialized"}`))
	return err
}

// Call sends a request and returns its result, or the *mcp.Error it failed with.
func (s *Session) Call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nextID++
	req, err := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": s.nextID, "method": method, "params": params})
	if err != nil {
		return nil, err
	}
	body, err := s.send(ctx, req)
	if err != nil {
		return nil, err
	}
	var res struct {
		Result json.RawMessage `json:"result"`
		Error  *mcp.Error      `json:"error"`
	}
	if err := json.Unmarshal(body, &res); err != nil {
		return nil, fmt.Errorf("%s: unreadable reply %q: %w", method, body, err)
	}
	if res.Error != nil {
		return nil, res.Error
	}
	return res.Result, nil
}

// ToolResult is what a tool call returned.
type ToolResult struct {
	Text    string
	IsError bool
}

func (s *Session) CallTool(ctx context.Context, name string, args map[string]any) (ToolResult, error) {
	raw, err := s.Call(ctx, "tools/call", map[string]any{"name": name, "arguments": args})
	if err != nil {
		return ToolResult{}, err
	}
	var res struct {
		Content []struct{ Type, Text string }
		IsError bool `json:"isError"`
	}
	if err := json.Unmarshal(raw, &res); err != nil || len(res.Content) == 0 {
		return ToolResult{}, fmt.Errorf("%s: no content in %s", name, raw)
	}
	return ToolResult{Text: res.Content[0].Text, IsError: res.IsError}, nil
}

// ReadResource returns the text of the first part of a resource.
func (s *Session) ReadResource(ctx context.Context, uri string) (string, error) {
	raw, err := s.Call(ctx, "resources/read", map[string]string{"uri": uri})
	if err != nil {
		return "", err
	}
	var res struct{ Contents []struct{ Text string } }
	if err := json.Unmarshal(raw, &res); err != nil || len(res.Contents) == 0 {
		return "", fmt.Errorf("no contents in %s", raw)
	}
	return res.Contents[0].Text, nil
}

// GetPrompt returns the text of a prompt's first message.
func (s *Session) GetPrompt(ctx context.Context, name string, args map[string]string) (string, error) {
	raw, err := s.Call(ctx, "prompts/get", map[string]any{"name": name, "arguments": args})
	if err != nil {
		return "", err
	}
	var res struct {
		Messages []struct{ Content struct{ Text string } }
	}
	if err := json.Unmarshal(raw, &res); err != nil || len(res.Messages) == 0 {
		return "", fmt.Errorf("no messages in %s", raw)
	}
	return res.Messages[0].Content.Text, nil
}
