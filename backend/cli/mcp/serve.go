package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"sync"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *Error          `json:"error,omitempty"`
}

// running tracks the requests being answered, so that the client can cancel one.
type running struct {
	mu      sync.Mutex
	cancels map[string]context.CancelFunc
}

func (r *running) start(ctx context.Context, id json.RawMessage) (context.Context, func()) {
	ctx, cancel := context.WithCancel(ctx)
	if r == nil {
		return ctx, cancel
	}
	key := string(id)
	r.mu.Lock()
	if r.cancels == nil {
		r.cancels = map[string]context.CancelFunc{}
	}
	r.cancels[key] = cancel
	r.mu.Unlock()
	return ctx, func() {
		r.mu.Lock()
		delete(r.cancels, key)
		r.mu.Unlock()
		cancel()
	}
}

func (r *running) cancel(id json.RawMessage) {
	if r == nil {
		return
	}
	r.mu.Lock()
	cancel := r.cancels[string(id)]
	r.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// process answers one message, or a batch of them, and returns the reply. A
// notification has none.
func (s *Server) process(ctx context.Context, sess *session, run *running, msg []byte) []byte {
	msg = bytes.TrimSpace(msg)
	if len(msg) > 0 && msg[0] == '[' {
		var batch []json.RawMessage
		if err := json.Unmarshal(msg, &batch); err != nil {
			return reply(nil, nil, &Error{Code: CodeParseError, Message: "parse error"})
		}
		if len(batch) == 0 {
			return reply(nil, nil, &Error{Code: CodeInvalidRequest, Message: "empty batch"})
		}
		var replies []json.RawMessage
		for _, m := range batch {
			if r := s.process(ctx, sess, run, m); r != nil {
				replies = append(replies, r)
			}
		}
		if len(replies) == 0 {
			return nil
		}
		out, _ := json.Marshal(replies)
		return out
	}

	var req rpcRequest
	if err := json.Unmarshal(msg, &req); err != nil {
		return reply(nil, nil, &Error{Code: CodeParseError, Message: "parse error"})
	}
	if req.Method == "" {
		return nil // a reply to something we never asked
	}
	if len(req.ID) == 0 { // a notification
		if req.Method == "notifications/cancelled" {
			var p struct {
				RequestID json.RawMessage `json:"requestId"`
			}
			if json.Unmarshal(req.Params, &p) == nil {
				run.cancel(p.RequestID)
			}
		}
		return nil
	}
	if req.JSONRPC != "2.0" {
		return reply(req.ID, nil, &Error{Code: CodeInvalidRequest, Message: "jsonrpc must be 2.0"})
	}
	ctx, done := run.start(ctx, req.ID)
	defer done()
	result, err := s.handle(ctx, sess, req.Method, req.Params)
	if err != nil {
		var rpc *Error
		if !errors.As(err, &rpc) {
			rpc = &Error{Code: CodeInternalError, Message: err.Error()}
		}
		return reply(req.ID, nil, rpc)
	}
	return reply(req.ID, result, nil)
}

func reply(id json.RawMessage, result any, e *Error) []byte {
	if len(id) == 0 {
		id = json.RawMessage("null")
	}
	res := rpcResponse{JSONRPC: "2.0", ID: id, Error: e}
	if e == nil {
		b, err := json.Marshal(result)
		if err != nil {
			res.Error = &Error{Code: CodeInternalError, Message: err.Error()}
		} else {
			res.Result = b
		}
	}
	out, _ := json.Marshal(res)
	return out
}

// Serve talks to one client over a pair of streams, a message to a line, until
// the client closes its end. Requests are answered concurrently, so a slow call
// doesn't hold up a ping or a cancellation.
func (s *Server) Serve(ctx context.Context, in io.Reader, out io.Writer) error {
	sess, run := &session{}, &running{}
	var wg sync.WaitGroup
	var write sync.Mutex
	var writeErr error
	send := func(b []byte) {
		if b == nil {
			return
		}
		write.Lock()
		defer write.Unlock()
		if _, err := out.Write(append(b, '\n')); err != nil && writeErr == nil {
			writeErr = err
		}
	}
	r := bufio.NewReader(in)
	for {
		line, err := r.ReadBytes('\n')
		if msg := bytes.TrimSpace(line); len(msg) > 0 {
			var head struct {
				ID     json.RawMessage `json:"id"`
				Method string          `json:"method"`
			}
			_ = json.Unmarshal(msg, &head)
			if head.Method == "initialize" || len(head.ID) == 0 {
				// The client's introduction, notifications and anything that
				// isn't a single request are handled before the next line is
				// read, so later requests know who is asking.
				send(s.process(ctx, sess, run, msg))
			} else {
				wg.Add(1)
				go func() {
					defer wg.Done()
					send(s.process(ctx, sess, run, msg))
				}()
			}
		}
		if err != nil {
			wg.Wait()
			write.Lock()
			defer write.Unlock()
			if errors.Is(err, io.EOF) {
				return writeErr
			}
			return err
		}
	}
}

// maxBody bounds a request; a tool call is small.
const maxBody = 4 << 20

// Handler serves the Streamable HTTP transport without sessions: each POST is
// a message (or a batch) answered in its own response, by a server that
// newServer builds for that request, so what it may do is decided by the
// request's own credentials. There is no stream for the server to push on, so
// GET is refused.
func Handler(newServer func(r *http.Request) *Server) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			http.Error(w, "this endpoint takes POST", http.StatusMethodNotAllowed)
			return
		}
		if v := r.Header.Get("MCP-Protocol-Version"); v != "" && !slices.Contains(protocolVersions, v) {
			http.Error(w, "unsupported MCP-Protocol-Version "+v, http.StatusBadRequest)
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))
		if err != nil {
			http.Error(w, "request too large or unreadable", http.StatusRequestEntityTooLarge)
			return
		}
		out := newServer(r).process(r.Context(), &session{}, nil, body)
		if out == nil {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(out)
	})
}
