package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"regexp"
	"slices"
	"strings"
	"sync"
)

// protocolVersions are the revisions the server speaks, newest first. The
// newest revisions are stateless and replace initialize with server/discover;
// clients that find it missing fall back to initialize, which is what is served.
var protocolVersions = []string{"2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"}

// ServerOptions configure a Server.
type ServerOptions struct {
	// Instructions tell the agent how to use the server as a whole.
	Instructions string
	// OnRequest runs before each request with its method and, once the client
	// has said who it is, the client. The context it returns goes on to the
	// handler.
	OnRequest func(ctx context.Context, method string, client *Implementation) context.Context
}

// Server holds the tools, resources and prompts one agent can use.
type Server struct {
	impl      Implementation
	opts      ServerOptions
	tools     []*tool
	templates []*template
	prompts   []*prompt
}

type tool struct {
	name, description string
	schema            schema
	required          []string
	call              func(ctx context.Context, args json.RawMessage) *CallToolResult
}

type template struct {
	ResourceTemplate
	match  *regexp.Regexp
	handle func(ctx context.Context, req *ReadResourceRequest) (*ReadResourceResult, error)
}

type prompt struct {
	Prompt
	handle func(ctx context.Context, req *GetPromptRequest) (*GetPromptResult, error)
}

func NewServer(impl *Implementation, opts *ServerOptions) *Server {
	s := &Server{impl: *impl}
	if opts != nil {
		s.opts = *opts
	}
	return s
}

// AddTool registers a tool whose arguments are decoded into In. A handler's
// error becomes a result flagged as an error, which the agent can read; so does
// an argument that is missing, unknown or of the wrong type. Registering a type
// that cannot be described, or a name twice, panics: both are mistakes in the
// program, found the first time it starts.
func AddTool[In any](s *Server, t *Tool, h func(context.Context, *CallToolRequest, In) (*CallToolResult, any, error)) {
	sc, err := inputSchema(reflect.TypeFor[In]())
	if err != nil {
		panic(fmt.Sprintf("mcp: tool %s: %v", t.Name, err))
	}
	if slices.ContainsFunc(s.tools, func(o *tool) bool { return o.name == t.Name }) {
		panic("mcp: tool " + t.Name + " registered twice")
	}
	required, _ := sc["required"].([]string)
	s.tools = append(s.tools, &tool{name: t.Name, description: t.Description, schema: sc, required: required,
		call: func(ctx context.Context, args json.RawMessage) *CallToolResult {
			in, err := decodeArgs[In](args, required)
			if err != nil {
				return failure(err)
			}
			res, _, err := h(ctx, &CallToolRequest{Name: t.Name}, in)
			if err != nil {
				return failure(err)
			}
			if res == nil {
				res = &CallToolResult{}
			}
			if res.Content == nil {
				res.Content = []Content{}
			}
			return res
		}})
}

func failure(err error) *CallToolResult {
	return &CallToolResult{Content: []Content{TextContent{Text: err.Error()}}, IsError: true}
}

// decodeArgs reads a tool's arguments, naming what is wrong with them.
func decodeArgs[In any](raw json.RawMessage, required []string) (In, error) {
	var in In
	if len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		raw = []byte("{}")
	}
	var given map[string]json.RawMessage
	if err := json.Unmarshal(raw, &given); err != nil {
		return in, errors.New("invalid arguments: they must be a JSON object")
	}
	var missing []string
	for _, name := range required {
		if v, ok := given[name]; !ok || string(v) == "null" {
			missing = append(missing, name)
		}
	}
	if len(missing) > 0 {
		return in, fmt.Errorf("invalid arguments: missing %s", strings.Join(missing, ", "))
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&in); err != nil {
		return in, fmt.Errorf("invalid arguments: %s", strings.TrimPrefix(err.Error(), "json: "))
	}
	return in, nil
}

// AddResourceTemplate registers resources named by a URI pattern such as
// issue://{key}.
func (s *Server) AddResourceTemplate(t *ResourceTemplate, h func(context.Context, *ReadResourceRequest) (*ReadResourceResult, error)) {
	pattern := regexp.QuoteMeta(t.URITemplate)
	pattern = regexp.MustCompile(`\\\{[^}]*\\\}`).ReplaceAllString(pattern, `[^/]+`)
	s.templates = append(s.templates, &template{ResourceTemplate: *t, match: regexp.MustCompile("^" + pattern + "$"), handle: h})
}

func (s *Server) AddPrompt(p *Prompt, h func(context.Context, *GetPromptRequest) (*GetPromptResult, error)) {
	s.prompts = append(s.prompts, &prompt{Prompt: *p, handle: h})
}

// session is what one connection has told the server. Over HTTP each request
// is its own session.
type session struct {
	mu     sync.Mutex
	client *Implementation
}

func (c *session) setClient(i *Implementation) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.client = i
}

func (c *session) getClient() *Implementation {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.client
}

// handle answers one request. Its error becomes the JSON-RPC error: an *Error
// keeps its code, and anything else is an internal error.
func (s *Server) handle(ctx context.Context, sess *session, method string, params json.RawMessage) (any, error) {
	if s.opts.OnRequest != nil {
		ctx = s.opts.OnRequest(ctx, method, sess.getClient())
	}
	switch method {
	case "initialize":
		var p struct {
			ProtocolVersion string          `json:"protocolVersion"`
			ClientInfo      *Implementation `json:"clientInfo"`
		}
		if err := decodeParams(params, &p); err != nil {
			return nil, err
		}
		if p.ClientInfo != nil && p.ClientInfo.Name != "" {
			sess.setClient(p.ClientInfo)
		}
		version := protocolVersions[0]
		if slices.Contains(protocolVersions, p.ProtocolVersion) {
			version = p.ProtocolVersion
		}
		caps := map[string]any{}
		if len(s.tools) > 0 {
			caps["tools"] = map[string]any{}
		}
		if len(s.templates) > 0 {
			caps["resources"] = map[string]any{}
		}
		if len(s.prompts) > 0 {
			caps["prompts"] = map[string]any{}
		}
		res := map[string]any{"protocolVersion": version, "capabilities": caps, "serverInfo": s.impl}
		if s.opts.Instructions != "" {
			res["instructions"] = s.opts.Instructions
		}
		return res, nil
	case "ping":
		return struct{}{}, nil
	case "tools/list":
		list := make([]map[string]any, 0, len(s.tools))
		for _, t := range s.tools {
			list = append(list, map[string]any{"name": t.name, "description": t.description, "inputSchema": t.schema})
		}
		return map[string]any{"tools": list}, nil
	case "tools/call":
		var p struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := decodeParams(params, &p); err != nil {
			return nil, err
		}
		i := slices.IndexFunc(s.tools, func(t *tool) bool { return t.name == p.Name })
		if i < 0 {
			return nil, &Error{Code: CodeInvalidParams, Message: fmt.Sprintf("unknown tool %q", p.Name)}
		}
		return s.tools[i].call(ctx, p.Arguments), nil
	case "resources/list":
		return map[string]any{"resources": []any{}}, nil
	case "resources/templates/list":
		list := make([]map[string]any, 0, len(s.templates))
		for _, t := range s.templates {
			item := map[string]any{"name": t.Name, "uriTemplate": t.URITemplate}
			if t.MIMEType != "" {
				item["mimeType"] = t.MIMEType
			}
			if t.Description != "" {
				item["description"] = t.Description
			}
			list = append(list, item)
		}
		return map[string]any{"resourceTemplates": list}, nil
	case "resources/read":
		var p ReadResourceParams
		if err := decodeParams(params, &p); err != nil {
			return nil, err
		}
		for _, t := range s.templates {
			if t.match.MatchString(p.URI) {
				return t.handle(ctx, &ReadResourceRequest{Params: &p})
			}
		}
		return nil, ResourceNotFoundError(p.URI)
	case "prompts/list":
		list := make([]*Prompt, 0, len(s.prompts))
		for _, p := range s.prompts {
			list = append(list, &p.Prompt)
		}
		return map[string]any{"prompts": list}, nil
	case "prompts/get":
		var p GetPromptParams
		if err := decodeParams(params, &p); err != nil {
			return nil, err
		}
		i := slices.IndexFunc(s.prompts, func(x *prompt) bool { return x.Name == p.Name })
		if i < 0 {
			return nil, &Error{Code: CodeInvalidParams, Message: fmt.Sprintf("unknown prompt %q", p.Name)}
		}
		return s.prompts[i].handle(ctx, &GetPromptRequest{Params: &p})
	}
	return nil, &Error{Code: CodeMethodNotFound, Message: "method not found: " + method}
}

func decodeParams(raw json.RawMessage, into any) error {
	if len(bytes.TrimSpace(raw)) == 0 {
		raw = []byte("{}")
	}
	if err := json.Unmarshal(raw, into); err != nil {
		return &Error{Code: CodeInvalidParams, Message: "invalid params: " + strings.TrimPrefix(err.Error(), "json: ")}
	}
	return nil
}
