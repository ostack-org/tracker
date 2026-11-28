package cli

import (
	"context"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// The server marks what a coding agent does with the agent's name, sent in the
// X-Agent header (see the API guard), so people see "Claude Code" beside the
// token owner's name.
const agentHeader = "X-Agent"

type agentKey struct{}

func withAgent(ctx context.Context, name string) context.Context {
	if name == "" {
		return ctx
	}
	return context.WithValue(ctx, agentKey{}, name)
}

func agentOf(ctx context.Context) string {
	s, _ := ctx.Value(agentKey{}).(string)
	return s
}

// agentFromUserAgent reads "claude-code/2.1.3 (cli)" as claude-code.
func agentFromUserAgent(ua string) string {
	name, _, _ := strings.Cut(strings.TrimSpace(ua), "/")
	switch strings.ToLower(name) {
	case "", "go-http-client", "curl", "mozilla", "node", "python-requests":
		return ""
	}
	return name
}

// tracking names each request after the client agent and, on every tool call,
// tells the server the agent is still at work, so its runs don't show idle.
func tracking(cl *Client, fallback string) mcp.Middleware {
	return func(next mcp.MethodHandler) mcp.MethodHandler {
		return func(ctx context.Context, method string, req mcp.Request) (mcp.Result, error) {
			name := fallback
			if r, ok := req.(interface{ ClientInfo() *mcp.Implementation }); ok {
				if info := r.ClientInfo(); info != nil && info.Name != "" {
					name = info.Name
				}
			}
			ctx = withAgent(ctx, name)
			if method == "tools/call" && name != "" {
				_ = cl.do(ctx, "POST", "org/agents/heartbeat", nil, nil) // best effort
			}
			return next(ctx, method, req)
		}
	}
}
