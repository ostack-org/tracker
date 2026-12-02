package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"app/api"
	"app/infrastructure/files/blob"
	"app/infrastructure/postgres/dbtest"
	"app/infrastructure/security"
)

type client struct {
	t *testing.T
	h http.Handler
	n int
}

type obj = map[string]any

func (c *client) do(want int, method, path, token string, body any) obj {
	c.t.Helper()
	return c.doH(want, method, path, token, body, nil)
}

func (c *client) doH(want int, method, path, token string, body any, header map[string]string) obj {
	c.t.Helper()
	b, ok := body.([]byte) // raw bodies pass through; anything else is JSON
	if !ok {
		b, _ = json.Marshal(body)
	}
	w := c.raw(want, method, path, token, b, header)
	out := obj{}
	_ = json.Unmarshal(w.Body.Bytes(), &out)
	return out
}

func (c *client) raw(want int, method, path, token string, body []byte, header map[string]string) *httptest.ResponseRecorder {
	c.t.Helper()
	r := httptest.NewRequest(method, path, bytes.NewReader(body))
	c.n++
	r.RemoteAddr = "10.0.0." + string(rune('0'+c.n%10)) + ":1" // spread over the limiter
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range header {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	c.h.ServeHTTP(w, r)
	if w.Code != want {
		c.t.Fatalf("%s %s: got %d want %d: %s", method, path, w.Code, want, w.Body)
	}
	return w
}

const pw = "correct horse battery"

func (c *client) user(email string) string {
	c.t.Helper()
	c.do(201, "POST", "/v1/auth/register", "", obj{"email": email, "password": pw, "display_name": email})
	return c.login(email)["access_token"].(string)
}

func (c *client) login(email string) obj {
	c.t.Helper()
	return c.do(200, "POST", "/v1/auth/login", "", obj{"email": email, "password": pw})
}

func setup(t *testing.T, open bool) (*client, dbtest.DB) {
	d := dbtest.New(t)
	return withRegistration(t, d, open), d
}

func withRegistration(t *testing.T, d dbtest.DB, open bool) *client {
	// A low cost: hashing at the real one would dominate the suite.
	passwords, err := security.NewPasswordsWithCost(1000)
	if err != nil {
		t.Fatal(err)
	}
	s := api.NewIdentity(d.Auth, d.App, passwords, bytes.Repeat([]byte("k"), 32), open)
	return &client{t: t, h: api.New(t.Context(), s, d.App, blob.Dir(t.TempDir()))}
}

func TestSessions(t *testing.T) {
	c, d := setup(t, true)
	c.user("a@example.com")
	c.do(409, "POST", "/v1/auth/register", "", obj{"email": "A@example.com", "password": pw, "display_name": "x"})
	c.do(400, "POST", "/v1/auth/register", "", obj{"email": "b@example.com", "password": "short", "display_name": "x"})
	c.do(401, "POST", "/v1/auth/login", "", obj{"email": "a@example.com", "password": "wrong wrong wrong"})
	c.do(401, "POST", "/v1/auth/login", "", obj{"email": "nobody@example.com", "password": pw})
	c.do(401, "GET", "/v1/me", "", nil)
	c.do(401, "GET", "/v1/me", "garbage", nil)

	s1 := c.login("A@Example.com")
	s2 := c.do(200, "POST", "/v1/auth/refresh", "", obj{"refresh_token": s1["refresh_token"]})
	c.do(200, "GET", "/v1/me", s2["access_token"].(string), nil)
	// Replay of the rotated token kills the whole session.
	c.do(401, "POST", "/v1/auth/refresh", "", obj{"refresh_token": s1["refresh_token"]})
	c.do(401, "POST", "/v1/auth/refresh", "", obj{"refresh_token": s2["refresh_token"]})
	c.do(401, "GET", "/v1/me", s2["access_token"].(string), nil)

	s3 := c.login("a@example.com")
	c.do(204, "POST", "/v1/auth/logout", s3["access_token"].(string), nil)
	c.do(401, "GET", "/v1/me", s3["access_token"].(string), nil)

	s4 := c.login("a@example.com")["access_token"].(string)
	if _, err := d.Owner.Exec(context.Background(), "UPDATE users SET deleted_at=now()"); err != nil {
		t.Fatal(err)
	}
	c.do(401, "GET", "/v1/me", s4, nil)
}

func TestInvites(t *testing.T) {
	c, d := setup(t, true)
	owner, mallory, bob := c.user("o@example.com"), c.user("m@example.com"), c.user("b@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	c.do(409, "POST", "/v1/orgs", bob, obj{"subdomain": "acme", "name": "Acme"})
	c.do(404, "GET", "/v1/orgs/acme/members", mallory, nil)
	c.do(404, "POST", "/v1/orgs/acme/invites", mallory, obj{"email": "m@example.com", "role": "owner"})

	inv := c.do(201, "POST", "/v1/orgs/acme/invites", owner, obj{"email": "B@example.com", "role": "admin"})
	c.do(403, "POST", "/v1/invites/accept", mallory, obj{"token": inv["token"]})
	c.do(200, "POST", "/v1/invites/accept", bob, obj{"token": inv["token"]})
	c.do(403, "POST", "/v1/invites/accept", bob, obj{"token": inv["token"]})
	c.do(403, "POST", "/v1/orgs/acme/invites", bob, obj{"email": "x@example.com", "role": "owner"})
	if m := c.do(200, "GET", "/v1/orgs/acme/members", bob, nil)["members"].([]any); len(m) != 2 {
		t.Fatalf("members: %v", m)
	}

	// Closed registration: invite required, email must match, failure leaves no user.
	closed := withRegistration(t, d, false)
	closed.do(403, "POST", "/v1/auth/register", "", obj{"email": "n@example.com", "password": pw, "display_name": "n"})
	inv = c.do(201, "POST", "/v1/orgs/acme/invites", owner, obj{"email": "n@example.com", "role": "member"})
	closed.do(403, "POST", "/v1/auth/register", "", obj{"email": "z@example.com", "password": pw, "display_name": "z", "invite_token": inv["token"]})
	closed.do(201, "POST", "/v1/auth/register", "", obj{"email": "n@example.com", "password": pw, "display_name": "n", "invite_token": inv["token"]})
	n := closed.login("n@example.com")["access_token"].(string)
	closed.do(200, "GET", "/v1/orgs/acme/members", n, nil)
	closed.do(403, "POST", "/v1/orgs/acme/invites", n, obj{"email": "x@example.com", "role": "member"})
	closed.do(401, "POST", "/v1/auth/login", "", obj{"email": "z@example.com", "password": pw})

	if _, err := d.Owner.Exec(context.Background(), "UPDATE memberships SET is_active=false WHERE role='member'"); err != nil {
		t.Fatal(err)
	}
	closed.do(404, "GET", "/v1/orgs/acme/members", n, nil)
}

func TestAPITokens(t *testing.T) {
	c, _ := setup(t, true)
	owner := c.user("o@example.com")
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "acme", "name": "Acme"})
	c.do(201, "POST", "/v1/orgs", owner, obj{"subdomain": "other", "name": "Other"})
	c.do(400, "POST", "/v1/orgs/acme/tokens", owner, obj{"name": "x", "scopes": []string{"root"}})

	agent := c.do(201, "POST", "/v1/orgs/acme/agents", owner, obj{"name": "Coder", "runtime": "claude_code"})
	c.do(404, "POST", "/v1/orgs/other/tokens", owner, obj{"name": "x", "scopes": []string{"org:read"}, "agent_id": agent["id"]})
	made := c.do(201, "POST", "/v1/orgs/acme/tokens", owner, obj{"name": "a", "scopes": []string{"org:read"}, "agent_id": agent["id"]})
	tok := made["token"].(string)
	narrow := c.do(201, "POST", "/v1/orgs/acme/tokens", owner, obj{"name": "n", "scopes": []string{"issues:read"}})["token"].(string)

	c.do(200, "GET", "/v1/orgs/acme/members", tok, nil)
	c.do(403, "GET", "/v1/orgs/acme/members", narrow, nil)
	c.do(404, "GET", "/v1/orgs/other/members", narrow, nil) // owner belongs, token does not
	if orgs := c.do(200, "GET", "/v1/me", narrow, nil)["organizations"].([]any); len(orgs) != 1 {
		t.Fatalf("token sees %v", orgs)
	}
	// A token cannot mint tokens, invites or organizations.
	c.do(403, "POST", "/v1/orgs/acme/tokens", narrow, obj{"name": "x", "scopes": []string{"org:read"}})
	c.do(403, "POST", "/v1/orgs/acme/invites", narrow, obj{"email": "x@example.com", "role": "member"})
	c.do(403, "POST", "/v1/orgs", narrow, obj{"subdomain": "evil", "name": "x"})

	if l := c.do(200, "GET", "/v1/orgs/acme/tokens", owner, nil)["tokens"].([]any); len(l) != 2 {
		t.Fatalf("tokens: %v", l)
	}
	c.do(404, "DELETE", "/v1/orgs/other/tokens/"+made["id"].(string), owner, nil)
	c.do(204, "DELETE", "/v1/orgs/acme/tokens/"+made["id"].(string), owner, nil)
	c.do(401, "GET", "/v1/orgs/acme/members", tok, nil)
}

func TestLoginIsRateLimited(t *testing.T) {
	c, _ := setup(t, true)
	for i := range 21 {
		c.n = -1 // same address every time
		want := 400
		if i == 20 {
			want = 429
		}
		c.do(want, "POST", "/v1/auth/login", "", []int{})
	}
}
