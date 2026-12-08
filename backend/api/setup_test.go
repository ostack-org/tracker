package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"sync"
	"testing"
)

var png = append([]byte("\x89PNG\r\n\x1a\n"), bytes.Repeat([]byte{0}, 64)...)

func TestSetup(t *testing.T) {
	c, d := setup(t, false)
	if c.do(200, "GET", "/v1/setup", "", nil)["needed"] != true {
		t.Fatal("a fresh install needs setup")
	}
	c.do(400, "POST", "/v1/setup", "", obj{"email": "a@example.com", "password": "short", "display_name": "Ada", "organization": "Acme"})
	c.do(400, "POST", "/v1/setup", "", obj{"email": "a@example.com", "password": pw, "display_name": "Ada", "organization": "  "})

	// Two browsers racing: exactly one claims the install.
	var wg sync.WaitGroup
	codes := make(chan int, 2)
	for _, e := range []string{"a@example.com", "b@example.com"} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			b, _ := json.Marshal(obj{"email": e, "password": pw, "display_name": e, "organization": "Acme Corp!"})
			w := httptest.NewRecorder()
			c.h.ServeHTTP(w, httptest.NewRequest("POST", "/v1/setup", bytes.NewReader(b)))
			codes <- w.Code
		}()
	}
	wg.Wait()
	close(codes)
	got := map[int]int{}
	for code := range codes {
		got[code]++
	}
	if got[201] != 1 || got[409] != 1 {
		t.Fatalf("setup race: %v", got)
	}
	if c.do(200, "GET", "/v1/setup", "", nil)["needed"] != false {
		t.Fatal("setup must run once")
	}
	c.do(409, "POST", "/v1/setup", "", obj{"email": "c@example.com", "password": pw, "display_name": "c", "organization": "Other"})

	var owner string
	for _, e := range []string{"a@example.com", "b@example.com"} {
		var n int
		_ = d.Owner.QueryRow(context.Background(), "SELECT count(*) FROM users WHERE email=$1", e).Scan(&n)
		if n == 1 {
			owner = c.login(e)["access_token"].(string)
		}
	}
	me := c.do(200, "GET", "/v1/me", owner, nil)
	org := me["organizations"].([]any)[0].(obj)
	if org["subdomain"] != "acme-corp" || org["name"] != "Acme Corp!" || org["role"] != "owner" || org["logo"] != nil {
		t.Fatalf("org: %v", org)
	}

	// Name and logo.
	c.do(204, "PATCH", "/v1/orgs/acme-corp", owner, obj{"name": "Acme"})
	c.do(400, "PUT", "/v1/orgs/acme-corp/logo", owner, []byte("<svg onload=alert(1)></svg>"))
	c.do(400, "PUT", "/v1/orgs/acme-corp/logo", owner, append(png, make([]byte, 1<<20)...))
	sha := c.do(200, "PUT", "/v1/orgs/acme-corp/logo", owner, png)["logo"].(string)
	w := c.raw(200, "GET", "/v1/logos/"+sha, "", nil, nil)
	if w.Header().Get("Content-Type") != "image/png" || !bytes.Equal(w.Body.Bytes(), png) {
		t.Fatalf("logo: %s %d bytes", w.Header().Get("Content-Type"), w.Body.Len())
	}
	org = c.do(200, "GET", "/v1/me", owner, nil)["organizations"].([]any)[0].(obj)
	if org["name"] != "Acme" || org["logo"] != sha {
		t.Fatalf("org after edit: %v", org)
	}
	c.do(204, "DELETE", "/v1/orgs/acme-corp/logo", owner, nil)
	c.raw(404, "GET", "/v1/logos/"+sha, "", nil, nil)
}

// TestSignup is a hosted install: anyone signs up with an organization of
// their own, and organizations stay apart.
func TestSignup(t *testing.T) {
	c, _ := setup(t, true)
	if s := c.do(200, "GET", "/v1/setup", "", nil); s["needed"] != false || s["signup"] != true {
		t.Fatalf("an open install needs no setup: %v", s)
	}
	c.do(403, "POST", "/v1/setup", "", obj{"email": "a@example.com", "password": pw, "display_name": "Ada", "organization": "Acme"})
	c.do(400, "POST", "/v1/signup", "", obj{"email": "a@example.com", "password": "short", "display_name": "Ada", "organization": "Acme"})

	ada := c.do(201, "POST", "/v1/signup", "", obj{"email": "a@example.com", "password": pw, "display_name": "Ada", "organization": "Acme"})
	if ada["organization"] != "acme" {
		t.Fatalf("signup: %v", ada)
	}
	// The same name again: its address is taken, and nothing is created.
	taken := c.do(409, "POST", "/v1/signup", "", obj{"email": "b@example.com", "password": pw, "display_name": "Bo", "organization": "Acme"})
	if taken["error"] != "the address /acme is taken" {
		t.Fatalf("taken: %v", taken)
	}
	c.do(401, "POST", "/v1/auth/login", "", obj{"email": "b@example.com", "password": pw})
	if c.do(409, "POST", "/v1/signup", "", obj{"email": "a@example.com", "password": pw, "display_name": "Ada", "organization": "Other"})["error"] != "an account with this email already exists; log in instead" {
		t.Fatal("signing up again names the email")
	}
	c.do(400, "POST", "/v1/signup", "", obj{"email": "b@example.com", "password": pw, "display_name": "Bo", "organization": "Acme", "subdomain": "Not ok!"})
	bo := c.do(201, "POST", "/v1/signup", "", obj{"email": "b@example.com", "password": pw, "display_name": "Bo", "organization": "Acme", "subdomain": "acme-two"})
	if bo["organization"] != "acme-two" {
		t.Fatalf("signup with an address: %v", bo)
	}

	adaToken := ada["tokens"].(obj)["access_token"].(string)
	boToken := bo["tokens"].(obj)["access_token"].(string)
	for token, want := range map[string]string{adaToken: "acme", boToken: "acme-two"} {
		orgs := c.do(200, "GET", "/v1/me", token, nil)["organizations"].([]any)
		if len(orgs) != 1 || orgs[0].(obj)["subdomain"] != want || orgs[0].(obj)["role"] != "owner" {
			t.Fatalf("orgs of %s: %v", want, orgs)
		}
	}
	c.do(404, "GET", "/v1/orgs/acme/members", boToken, nil)
	if c.do(409, "POST", "/v1/orgs", adaToken, obj{"subdomain": "acme-two", "name": "Mine"})["error"] != "the address /acme-two is taken" {
		t.Fatal("creating an organization names a taken address")
	}
}

func TestSignupClosed(t *testing.T) {
	c, _ := setup(t, false)
	if c.do(200, "GET", "/v1/setup", "", nil)["signup"] != false {
		t.Fatal("a closed install has no sign-up")
	}
	c.do(403, "POST", "/v1/signup", "", obj{"email": "a@example.com", "password": pw, "display_name": "Ada", "organization": "Acme"})
}

func TestInviteLinks(t *testing.T) {
	c, d := setup(t, false)
	s := c.do(201, "POST", "/v1/setup", "", obj{"email": "o@example.com", "password": pw, "display_name": "Owner", "organization": "Acme"})
	owner := s["tokens"].(obj)["access_token"].(string)
	if s["organization"] != "acme" {
		t.Fatalf("setup: %v", s)
	}
	if c.do(200, "GET", "/v1/orgs/acme/invite-link", owner, nil)["link"] != nil {
		t.Fatal("no link yet")
	}
	c.do(403, "POST", "/v1/auth/register", "", obj{"email": "x@example.com", "password": pw, "display_name": "x"})

	first := c.do(201, "POST", "/v1/orgs/acme/invite-link", owner, nil)["token"].(string)
	link := c.do(201, "POST", "/v1/orgs/acme/invite-link", owner, nil)
	token := link["token"].(string)
	if link["link"].(obj)["role"] != "member" || link["link"].(obj)["created_by_name"] != "Owner" {
		t.Fatalf("link: %v", link)
	}
	// A new link replaces the old one.
	c.do(404, "GET", "/v1/invite-links/"+first, "", nil)
	c.do(403, "POST", "/v1/auth/register", "", obj{"email": "x@example.com", "password": pw, "display_name": "x", "invite_link": first})
	if info := c.do(200, "GET", "/v1/invite-links/"+token, "", nil); info["name"] != "Acme" || info["subdomain"] != "acme" || info["role"] != nil {
		t.Fatalf("info: %v", info)
	}

	// Anyone with the link signs up as a member; any email works.
	c.do(201, "POST", "/v1/auth/register", "", obj{"email": "m@example.com", "password": pw, "display_name": "M", "invite_link": token})
	member := c.login("m@example.com")["access_token"].(string)
	org := c.do(200, "GET", "/v1/me", member, nil)["organizations"].([]any)[0].(obj)
	if org["role"] != "member" {
		t.Fatalf("member: %v", org)
	}
	c.do(403, "GET", "/v1/orgs/acme/invite-link", member, nil)
	c.do(403, "POST", "/v1/orgs/acme/invite-link", member, nil)

	// Someone already signed in joins with the link; joining twice changes nothing.
	open := withRegistration(t, d, true)
	other := open.user("x@example.com")
	c.do(404, "GET", "/v1/orgs/acme/members", other, nil)
	c.do(200, "POST", "/v1/invite-links/"+token+"/join", other, nil)
	if r := c.do(200, "POST", "/v1/invite-links/"+token+"/join", member, nil); r["organization"] != "acme" {
		t.Fatalf("rejoin: %v", r)
	}
	if m := c.do(200, "GET", "/v1/orgs/acme/members", other, nil)["members"].([]any); len(m) != 3 {
		t.Fatalf("members: %v", m)
	}

	// A link lasts a day, and revoking ends it at once.
	if _, err := d.Owner.Exec(context.Background(), "UPDATE organization_invite_links SET expires_at = now() - interval '1 second'"); err != nil {
		t.Fatal(err)
	}
	c.do(404, "GET", "/v1/invite-links/"+token, "", nil)
	if c.do(200, "GET", "/v1/orgs/acme/invite-link", owner, nil)["link"] != nil {
		t.Fatal("an expired link is not live")
	}
	token = c.do(201, "POST", "/v1/orgs/acme/invite-link", owner, nil)["token"].(string)
	c.do(204, "DELETE", "/v1/orgs/acme/invite-link", owner, nil)
	c.do(404, "GET", "/v1/invite-links/"+token, "", nil)
	c.do(403, "POST", "/v1/auth/register", "", obj{"email": "late@example.com", "password": pw, "display_name": "L", "invite_link": token})
}
