package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// client calls the HTTP API. The seeder is a client like the web app and tm,
// so every rule of the domain applies to the demo data too.
type client struct {
	base, org string
	http      *http.Client
}

// as is someone calling the API: a person with a session or a coding agent
// with that person's API token.
type as struct {
	c     *client
	token string
	agent string // the X-Agent header; empty for a person
}

type obj = map[string]any

// do sends body as JSON and decodes the answer into out, if given. A path
// starting with "org/" is under the demo organization. Any error stops the
// seeder: a half-seeded install is better reset than patched.
func (a as) do(method, path string, body, out any) {
	if err := a.try(method, path, body, out); err != nil {
		fail("%s %s: %v", method, path, err)
	}
}

func (a as) try(method, path string, body, out any) error {
	if rest, ok := strings.CutPrefix(path, "org/"); ok {
		path = "/v1/orgs/" + a.c.org + "/" + rest
	}
	var rd io.Reader
	if raw, ok := body.([]byte); ok {
		rd = bytes.NewReader(raw)
	} else if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, a.c.base+path, rd)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if a.token != "" {
		req.Header.Set("Authorization", "Bearer "+a.token)
	}
	if a.agent != "" {
		req.Header.Set("X-Agent", a.agent)
	}
	res, err := a.c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	if res.StatusCode >= 300 {
		return &apiError{res.StatusCode, strings.TrimSpace(string(b))}
	}
	if out != nil && len(b) > 0 {
		return json.Unmarshal(b, out)
	}
	return nil
}

type apiError struct {
	status int
	body   string
}

func (e *apiError) Error() string { return fmt.Sprintf("HTTP %d: %s", e.status, e.body) }

// waitReady waits for the server to answer its readiness check.
func (c *client) waitReady(timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	for {
		res, err := c.http.Get(c.base + "/readyz")
		if err == nil {
			res.Body.Close()
			if res.StatusCode == http.StatusNoContent {
				return nil
			}
		}
		if time.Now().After(deadline) {
			return fmt.Errorf("the server at %s is not ready after %s (run `make up`)", c.base, timeout)
		}
		time.Sleep(time.Second)
	}
}
