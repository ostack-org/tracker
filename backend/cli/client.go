// Package cli is the headless command-line client and the MCP server agents
// use. Both talk to the HTTP API with an API token, so they can do exactly
// what that token's user may do and nothing more.
package cli

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Config is saved by `init`. Environment variables override it, so agents in
// CI or containers need no file.
type Config struct {
	Server string `json:"server"`
	Org    string `json:"org"`
	Token  string `json:"token"`
	Space  string `json:"space,omitempty"`  // default space for new tasks
	Active string `json:"active,omitempty"` // issue being worked on, for tracking
}

const appDir = "tm"

func configPath() (string, error) {
	if p := os.Getenv("TM_CONFIG"); p != "" {
		return p, nil
	}
	d, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(d, appDir, "config.json"), nil
}

func loadConfig() (Config, error) {
	var c Config
	p, err := configPath()
	if err != nil {
		return c, err
	}
	if b, err := os.ReadFile(p); err == nil {
		if err := json.Unmarshal(b, &c); err != nil {
			return c, fmt.Errorf("%s: %w", p, err)
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return c, err
	}
	for env, f := range map[string]*string{"TM_URL": &c.Server, "TM_ORG": &c.Org, "TM_TOKEN": &c.Token, "TM_SPACE": &c.Space} {
		if v := os.Getenv(env); v != "" {
			*f = v
		}
	}
	return c, nil
}

func saveConfig(c Config) error {
	p, err := configPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		return err
	}
	b, _ := json.MarshalIndent(c, "", "  ")
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, append(b, '\n'), 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, p)
}

var httpClient = &http.Client{Timeout: 30 * time.Second}

// Client calls the API.
type Client struct {
	base, org, token string
	http             *http.Client
}

// NewClient returns a client for one organization with an API token.
func NewClient(server, org, token string) (*Client, error) {
	return newClient(Config{Server: server, Org: org, Token: token})
}

func newClient(c Config) (*Client, error) {
	if c.Server == "" || c.Org == "" || c.Token == "" {
		return nil, errors.New("not set up: run `tm init` (or set TM_URL, TM_ORG and TM_TOKEN)")
	}
	return &Client{base: strings.TrimRight(c.Server, "/"), org: c.Org, token: c.Token, http: httpClient}, nil
}

// APIError is an error response from the server.
type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string { return fmt.Sprintf("%s (HTTP %d)", e.Message, e.Status) }

// do sends a request. Paths starting with "org/" are under the configured
// organization.
func (c *Client) do(ctx context.Context, method, path string, body, out any, headers ...string) error {
	if rest, ok := strings.CutPrefix(path, "org/"); ok {
		path = "/v1/orgs/" + url.PathEscape(c.org) + "/" + rest
	}
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.base+path, rd)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	if a := agentOf(ctx); a != "" {
		req.Header.Set(agentHeader, a)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(io.LimitReader(res.Body, 16<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 300 {
		var e struct {
			Error string `json:"error"`
		}
		if json.Unmarshal(data, &e) != nil || e.Error == "" {
			e.Error = http.StatusText(res.StatusCode)
		}
		return &APIError{res.StatusCode, e.Error}
	}
	if out != nil && len(data) > 0 {
		return json.Unmarshal(data, out)
	}
	return nil
}

func esc(s string) string { return url.PathEscape(s) }

// --- API shapes the client reads ---

type Person struct {
	ID          string `json:"id"`
	DisplayName string `json:"display_name"`
}

type Named struct {
	Name     string `json:"name"`
	Category string `json:"category,omitempty"`
}

type IssueRef struct {
	Key            string  `json:"key"`
	Title          string  `json:"title"`
	Type           string  `json:"type,omitempty"`
	Status         string  `json:"status,omitempty"`
	StatusCategory string  `json:"status_category,omitempty"`
	Assignee       *Person `json:"assignee,omitempty"`
}

type Issue struct {
	Key         string     `json:"key"`
	Space       string     `json:"space"`
	Title       string     `json:"title"`
	Description *string    `json:"description"`
	Type        Named      `json:"type"`
	Status      Named      `json:"status"`
	Priority    *Named     `json:"priority"`
	Resolution  *Named     `json:"resolution"`
	Assignee    *Person    `json:"assignee"`
	Reporter    *Person    `json:"reporter"`
	Parent      *IssueRef  `json:"parent"`
	Children    []IssueRef `json:"children"`
	Labels      []string   `json:"labels"`
	Version     int32      `json:"version"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

type Card struct {
	Key      string  `json:"key"`
	Title    string  `json:"title"`
	Type     string  `json:"type"`
	Status   Named   `json:"status"`
	ColumnID *string `json:"column_id"`
	Priority *string `json:"priority"`
	Assignee *Person `json:"assignee"`
	Parent   *struct {
		Key   string `json:"key"`
		Title string `json:"title"`
	} `json:"parent"`
}

type Comment struct {
	Author    *Person   `json:"author"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"created_at"`
}

type Transition struct {
	Name     string `json:"name"`
	ToStatus Named  `json:"to_status"`
}

// Criteria mirrors the server's structured filter. There is no query
// language: a natural-language request is turned into these fields.
type Criteria struct {
	Spaces           []string `json:"spaces,omitempty" jsonschema:"space keys, e.g. PAY"`
	Types            []string `json:"types,omitempty" jsonschema:"issue type names: Task, Bug, Story, Epic, Sub-task"`
	Statuses         []string `json:"statuses,omitempty" jsonschema:"status names, e.g. In Progress"`
	StatusCategories []string `json:"status_categories,omitempty" jsonschema:"todo, in_progress or done"`
	Priorities       []string `json:"priorities,omitempty" jsonschema:"priority names, e.g. High"`
	Assignees        []string `json:"assignees,omitempty" jsonschema:"me, unassigned or user ids"`
	Labels           []string `json:"labels,omitempty"`
	Text             string   `json:"text,omitempty" jsonschema:"words in the title, or an exact issue key"`
}

type SearchResult struct {
	Issues []Card  `json:"issues"`
	Next   *string `json:"next"`
}

func (c *Client) me(ctx context.Context) (Person, error) {
	var out struct {
		User Person `json:"user"`
	}
	err := c.do(ctx, "GET", "/v1/me", nil, &out)
	return out.User, err
}

func (c *Client) issue(ctx context.Context, key string) (Issue, error) {
	var out Issue
	err := c.do(ctx, "GET", "org/issues/"+esc(key), nil, &out)
	return out, err
}

func (c *Client) search(ctx context.Context, cr Criteria, limit int, cursor string) (SearchResult, error) {
	var out SearchResult
	err := c.do(ctx, "POST", "org/search", map[string]any{"criteria": cr, "limit": limit, "cursor": cursor}, &out)
	return out, err
}

func (c *Client) transitions(ctx context.Context, key string) ([]Transition, error) {
	var out struct {
		Transitions []Transition `json:"transitions"`
	}
	err := c.do(ctx, "GET", "org/issues/"+esc(key)+"/transitions", nil, &out)
	return out.Transitions, err
}

// transition moves an issue, adding the comment with the move: some
// transitions require one.
func (c *Client) transition(ctx context.Context, key, to, comment string) (Issue, error) {
	var out Issue
	body := map[string]any{"transition": to}
	if comment != "" {
		body["comment"] = comment
	}
	err := c.do(ctx, "POST", "org/issues/"+esc(key)+"/transitions", body, &out)
	return out, err
}

// transitionTo moves an issue into the first status of a category
// (todo, in_progress, done), if it is not there already. The comment goes
// with the move, or on its own when the issue doesn't move.
func (c *Client) transitionTo(ctx context.Context, key, category, comment string) (Issue, error) {
	is, err := c.issue(ctx, key)
	if err != nil {
		return is, err
	}
	if is.Status.Category == category {
		if comment != "" {
			err = c.comment(ctx, key, comment)
		}
		return is, err
	}
	ts, err := c.transitions(ctx, key)
	if err != nil {
		return is, err
	}
	for _, t := range ts {
		if t.ToStatus.Category == category {
			return c.transition(ctx, key, t.Name, comment)
		}
	}
	return is, fmt.Errorf("%s: no transition from %q into a %s status", key, is.Status.Name, category)
}

// report sets the status of my agent on an issue: working, waiting, blocked,
// done, failed or stopped.
func (c *Client) report(ctx context.Context, key, status, note string) error {
	return c.do(ctx, "PUT", "org/issues/"+esc(key)+"/agent", map[string]any{"status": status, "note": note}, nil)
}

func (c *Client) comment(ctx context.Context, key, body string) error {
	return c.do(ctx, "POST", "org/issues/"+esc(key)+"/comments", map[string]any{"body": body}, nil)
}

type CreateInput struct {
	Space       string         `json:"-"`
	Title       string         `json:"title"`
	Description *string        `json:"description,omitempty"`
	Type        string         `json:"type,omitempty"`
	Priority    *string        `json:"priority,omitempty"`
	Parent      *string        `json:"parent,omitempty"`
	Labels      []string       `json:"labels,omitempty"`
	AssigneeID  *string        `json:"assignee_id,omitempty"`
	Fields      map[string]any `json:"fields,omitempty"`
}

// create adds an issue. The idempotency key makes a retried call (an agent
// re-running a tool) return the first issue instead of a duplicate.
func (c *Client) create(ctx context.Context, in CreateInput, idem string) (Issue, error) {
	var out Issue
	var h []string
	if idem != "" {
		h = []string{"Idempotency-Key", idem}
	}
	err := c.do(ctx, "POST", "org/spaces/"+esc(in.Space)+"/issues", in, &out, h...)
	return out, err
}
