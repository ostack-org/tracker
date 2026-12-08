// Command demo seeds a fresh install with a demo organization: people, spaces,
// boards and sprints, work items, projects, initiatives, documents, memory and
// coding agents at work. It is a client of the HTTP API, so the data goes
// through the same use cases and rules as anything a person or agent does.
//
//	make demo                      # start the stack and seed it
//	go run ./cmd/demo -url URL     # seed a server that is already running
package main

import (
	"flag"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"
)

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "demo: "+format+"\n", args...)
	os.Exit(1)
}

func main() {
	def := os.Getenv("DEMO_URL")
	if def == "" {
		def = "http://127.0.0.1:8080"
	}
	url := flag.String("url", def, "the server to seed")
	flag.Parse()

	c := &client{base: strings.TrimRight(*url, "/"), http: &http.Client{Timeout: 30 * time.Second}}
	if err := c.waitReady(90 * time.Second); err != nil {
		fail("%v", err)
	}
	s := &seeder{c: c, people: map[string]as{}, ids: map[string]string{}, keys: map[string]string{},
		projects: map[string]string{}, docs: map[string]string{}}
	if !s.setUp() {
		return
	}
	s.join()
	s.plan()
	s.fill()
	s.agents()
	s.remember()
	s.report()
}

type seeder struct {
	c        *client
	people   map[string]as     // handle to session
	ids      map[string]string // handle to user id
	keys     map[string]string // item title to issue key
	projects map[string]string // project name to id
	docs     map[string]string // document title to id
}

func (s *seeder) by(handle string) as { return s.people[handle] }

func (s *seeder) person(handle string) person {
	for _, p := range people {
		if p.handle == handle {
			return p
		}
	}
	fail("no person %q", handle)
	return person{}
}

// setUp claims a fresh install for the owner, or signs the owner up on one
// with open sign-up. On an install seeded before it reports that and returns
// false; any other install is left alone.
func (s *seeder) setUp() bool {
	var status struct{ Needed, Signup bool }
	as{c: s.c}.do("GET", "/v1/setup", nil, &status)
	o := s.person(owner)
	if !status.Needed {
		if _, err := s.login(o); err == nil {
			fmt.Printf("This install is already seeded. Sign in at %s as %s with %q.\n", s.c.base, o.email, password)
			fmt.Println("To seed it again, run `make reset` and then `make demo`.")
			return false
		}
	}
	if !status.Needed && !status.Signup {
		fail("this install is already set up, and not by the demo. Run `make reset` to start over (it deletes all data), then `make demo`")
	}
	var out struct {
		Tokens struct {
			AccessToken string `json:"access_token"`
		}
		Organization string
	}
	start := "/v1/setup"
	if status.Signup {
		start = "/v1/signup"
	}
	as{c: s.c}.do("POST", start, obj{"email": o.email, "password": password, "display_name": o.name, "organization": orgName}, &out)
	s.c.org = out.Organization
	s.people[owner] = as{c: s.c, token: out.Tokens.AccessToken}
	s.ids[owner] = s.me(s.by(owner))
	s.by(owner).do("PUT", "org/logo", logo(), nil)
	fmt.Printf("Set up %s (%s)\n", orgName, s.c.org)
	return true
}

func (s *seeder) login(p person) (as, error) {
	var t struct {
		AccessToken string `json:"access_token"`
	}
	err := as{c: s.c}.try("POST", "/v1/auth/login", obj{"email": p.email, "password": password}, &t)
	return as{c: s.c, token: t.AccessToken}, err
}

func (s *seeder) me(a as) string {
	var me struct {
		User struct{ ID string }
	}
	a.do("GET", "/v1/me", nil, &me)
	return me.User.ID
}

// join brings the team in through an invite link, as people join a real install.
func (s *seeder) join() {
	var link struct{ Token string }
	s.by(owner).do("POST", "org/invite-link", nil, &link)
	for _, p := range people {
		if p.handle == owner {
			continue
		}
		as{c: s.c}.do("POST", "/v1/auth/register", obj{"email": p.email, "password": password,
			"display_name": p.name, "invite_link": link.Token}, nil)
		a, err := s.login(p)
		if err != nil {
			fail("sign in as %s: %v", p.email, err)
		}
		s.people[p.handle], s.ids[p.handle] = a, s.me(a)
	}
	s.by(owner).do("DELETE", "org/invite-link", nil, nil)
	fmt.Printf("%d people joined\n", len(people))
}

func day(offset int) string { return time.Now().AddDate(0, 0, offset).Format("2006-01-02") }

func at(offset int) time.Time {
	y, m, d := time.Now().AddDate(0, 0, offset).Date()
	return time.Date(y, m, d, 9, 0, 0, 0, time.UTC)
}

// plan makes the projects with their milestones, and the initiatives above them.
func (s *seeder) plan() {
	for _, p := range projects {
		var out struct{ ID string }
		s.by(p.lead).do("POST", "org/projects", obj{"name": p.name, "summary": p.summary, "status": p.status,
			"icon": p.icon, "color": p.color, "priority": p.priority, "start_date": day(p.start), "target_date": day(p.target)}, &out)
		s.projects[p.name] = out.ID
		for _, m := range p.milestones {
			s.by(p.lead).do("POST", "org/projects/"+out.ID+"/milestones", obj{"name": m.name, "target_date": day(m.target)}, nil)
		}
	}
	for _, n := range initiatives {
		var out struct{ ID string }
		s.by(n.owner).do("POST", "org/initiatives", obj{"name": n.name, "summary": n.summary, "status": n.status,
			"icon": n.icon, "color": n.color, "target_date": day(n.target), "projects": n.projects}, &out)
		if n.update != nil {
			s.by(n.update.who).do("POST", "org/initiatives/"+out.ID+"/updates", obj{"health": n.update.health, "body": n.update.body}, nil)
		}
	}
	fmt.Printf("%d projects, %d initiatives\n", len(projects), len(initiatives))
}

// fill makes each space with its members, documents, work items and boards,
// then links and discusses the work.
func (s *seeder) fill() {
	n := 0
	for _, sp := range spaces {
		lead := s.by(sp.lead)
		lead.do("POST", "org/spaces", obj{"key": sp.key, "name": sp.name, "description": sp.desc}, nil)
		for _, m := range sp.members {
			lead.do("POST", "org/spaces/"+sp.key+"/members", obj{"role": "Member", "user_id": s.ids[m]}, nil)
		}
		s.documents(sp)
		for _, it := range sp.items {
			n += s.create(sp, it, "")
		}
		for _, b := range sp.boards {
			var out struct{ ID string }
			body := obj{"name": b.name, "type": b.typ, "space": sp.key}
			if b.request != "" {
				body["request"] = b.request
			}
			if b.criteria != nil {
				body["criteria"] = b.criteria
			}
			lead.do("POST", "org/boards", body, &out)
			if b.typ == "scrum" {
				s.sprints(sp, out.ID)
			}
		}
		s.settle(sp.items, sp.lead, func(item) bool { return true })
	}
	for _, l := range links {
		s.by(owner).do("POST", "org/issues/"+s.key(l.from)+"/links", obj{"type": l.kind, "issue": s.key(l.to)}, nil)
	}
	for _, c := range comments {
		s.by(c.who).do("POST", "org/issues/"+s.key(c.on)+"/comments", obj{"body": c.body}, nil)
	}
	for _, p := range projects {
		for _, u := range p.updates {
			s.by(u.who).do("POST", "org/projects/"+s.projects[p.name]+"/updates", obj{"health": u.health, "body": u.body}, nil)
		}
	}
	fmt.Printf("%d spaces, %d work items\n", len(spaces), n)
}

func (s *seeder) key(title string) string {
	k, ok := s.keys[title]
	if !ok {
		fail("no work item %q", title)
	}
	return k
}

// create files the item and its children, and returns how many it made.
func (s *seeder) create(sp space, it item, parent string) int {
	body := obj{"title": it.title, "type": it.typ}
	if it.desc != "" {
		body["description"] = it.desc
	}
	if it.priority != "" {
		body["priority"] = it.priority
	}
	if it.who != "" {
		body["assignee_id"] = s.ids[it.who]
	}
	if parent != "" {
		body["parent"] = parent
	}
	if it.project != "" {
		body["project"] = it.project
	}
	if it.milestone != "" {
		body["milestone"] = it.milestone
	}
	if len(it.labels) > 0 {
		body["labels"] = it.labels
	}
	if it.points > 0 {
		body["fields"] = obj{"Story points": it.points}
	}
	var out struct{ Key string }
	s.by(filer(sp, it)).do("POST", "org/spaces/"+sp.key+"/issues", body, &out)
	s.keys[it.title] = out.Key
	n := 1
	for _, k := range it.kids {
		n += s.create(sp, k, out.Key)
	}
	return n
}

// filer is who files and moves an item: its assignee, or the space's lead.
func filer(sp space, it item) string {
	if it.who != "" {
		return it.who
	}
	return sp.lead
}

// settle moves the items that match, and their children, to their status.
// Done work passes through In Progress, so its history reads as real work.
func (s *seeder) settle(items []item, lead string, match func(item) bool) {
	for _, it := range items {
		s.settle(it.kids, lead, match)
		if !match(it) || it.status == "" || it.status == "To Do" {
			continue
		}
		who := s.by(filer(space{lead: lead}, it))
		var now struct{ Status struct{ Name string } }
		who.do("GET", "org/issues/"+s.key(it.title), nil, &now)
		if now.Status.Name == it.status {
			continue
		}
		if now.Status.Name != "In Progress" {
			who.do("POST", "org/issues/"+s.key(it.title)+"/transitions", obj{"transition": "In Progress"}, nil)
		}
		if it.status != "In Progress" {
			who.do("POST", "org/issues/"+s.key(it.title)+"/transitions", obj{"transition": it.status}, nil)
		}
	}
}

// sprints gives the scrum board a closed sprint, the active one and the next:
// the first sprint's done work stays in it and the rest carries over.
func (s *seeder) sprints(sp space, board string) {
	lead := s.by(sp.lead)
	plan := []struct {
		name, goal string
		start, end int
	}{
		sprintClosed: {"PAY Sprint 1", "Store cards safely and stop double charges", -24, -10},
		sprintActive: {"PAY Sprint 2", "Wallets in checkout", -10, 4},
		sprintNext:   {"PAY Sprint 3", "Plans and decline alerts", 4, 18},
	}
	ids := make([]string, len(plan))
	for i, p := range plan {
		if p.name == "" {
			continue
		}
		var out struct{ ID string }
		lead.do("POST", "org/boards/"+board+"/sprints", obj{"name": p.name, "goal": p.goal, "start_at": at(p.start), "end_at": at(p.end)}, &out)
		ids[i] = out.ID
	}
	in := make([][]string, len(plan))
	var walk func([]item)
	walk = func(items []item) {
		for _, it := range items {
			if it.sprint != backlog {
				in[it.sprint] = append(in[it.sprint], s.key(it.title))
			}
			walk(it.kids)
		}
	}
	walk(sp.items)
	for i, keys := range in {
		if len(keys) > 0 {
			lead.do("POST", "org/sprints/"+ids[i]+"/issues", obj{"issues": keys}, nil)
		}
	}
	lead.do("POST", "org/sprints/"+ids[sprintClosed]+"/start", nil, nil)
	s.settle(sp.items, sp.lead, func(it item) bool { return it.sprint == sprintClosed && it.status == "Done" })
	lead.do("POST", "org/sprints/"+ids[sprintClosed]+"/complete", obj{"move_to": ids[sprintActive]}, nil)
	lead.do("POST", "org/sprints/"+ids[sprintActive]+"/start", nil, nil)
}

// documents keeps the space's documents in their groups.
func (s *seeder) documents(sp space) {
	lead := s.by(sp.lead)
	groups := map[string]string{}
	for _, d := range sp.docs {
		body := obj{"title": d.title, "body": d.body}
		if d.group != "" {
			if _, ok := groups[d.group]; !ok {
				var g struct{ ID string }
				lead.do("POST", "org/spaces/"+sp.key+"/document-groups", obj{"name": d.group}, &g)
				groups[d.group] = g.ID
			}
			body["group_id"] = groups[d.group]
		}
		var out struct{ ID string }
		lead.do("POST", "org/spaces/"+sp.key+"/documents", body, &out)
		s.docs[d.title] = out.ID
	}
}

// agent is Leo's Claude Code: his API token, naming itself in X-Agent.
func (s *seeder) agent() as {
	var tok struct{ Token string }
	s.by("leo").do("POST", "org/tokens", obj{"name": "Claude Code", "expires_in_days": 30,
		"scopes": []string{"org:read", "spaces:read", "issues:read", "issues:write", "memory:read", "memory:write"}}, &tok)
	return as{c: s.c, token: tok.Token, agent: "claude_code"}
}

// agents shows coding agents at work: one working, one waiting on its person
// and one blocked, each with a comment in the issue's agent activity.
func (s *seeder) agents() {
	a := s.agent()
	s.people["agent"] = a
	for _, r := range agentRuns {
		key := s.key(r.on)
		a.do("PUT", "org/issues/"+key+"/agent", obj{"status": "working", "note": "Reading the issue and its links"}, nil)
		a.do("POST", "org/issues/"+key+"/comments", obj{"body": r.comment}, nil)
		if r.status != "working" || r.note != "" {
			a.do("PUT", "org/issues/"+key+"/agent", obj{"status": r.status, "note": r.note}, nil)
		}
	}
	fmt.Printf("%d agent runs\n", len(agentRuns))
}

// remember keeps the team's memory, citing the work and documents it came from.
func (s *seeder) remember() {
	for _, m := range memories {
		body := obj{"kind": m.kind, "title": m.title, "body": m.body}
		for k, v := range map[string]string{"scope": m.scope, "space": m.space, "tier": m.tier} {
			if v != "" {
				body[k] = v
			}
		}
		if m.issue != "" {
			body["issue"] = s.key(m.issue)
		}
		var sources []string
		for _, src := range m.sources {
			if title, ok := strings.CutPrefix(src, "doc:"); ok {
				id, found := s.docs[title]
				if !found {
					fail("no document %q", title)
				}
				sources = append(sources, "doc:"+id)
			} else {
				sources = append(sources, s.key(src))
			}
		}
		if len(sources) > 0 {
			body["sources"] = sources
		}
		path := "org/memory"
		if m.propose {
			path += "/proposals"
		}
		s.by(m.who).do("POST", path, body, nil)
	}
	fmt.Printf("%d memories\n", len(memories))
}

func (s *seeder) report() {
	o := s.person(owner)
	fmt.Printf("\nDemo ready at %s\nSign in as %s (owner) with password %q.\n", s.c.base, o.email, password)
	var others []string
	for _, p := range people {
		if p.handle != owner {
			others = append(others, p.email)
		}
	}
	fmt.Printf("The others use the same password: %s.\n", strings.Join(others, ", "))
}
