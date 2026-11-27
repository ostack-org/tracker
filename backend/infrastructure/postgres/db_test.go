package postgres_test

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/dbtest"
	"app/infrastructure/postgres/store"
)

type tenant struct{ org, user, peer, space, typ, status, issue, chat, agent uuid.UUID }

var ctx = context.Background()

// seed inserts as the owner, which bypasses RLS.
func seed(t *testing.T, d dbtest.DB, name string) tenant {
	t.Helper()
	var x tenant
	one := func(dst *uuid.UUID, sql string, args ...any) {
		t.Helper()
		if !strings.HasPrefix(sql, "SELECT") {
			sql += " RETURNING id"
		}
		if err := d.Owner.QueryRow(ctx, sql, args...).Scan(dst); err != nil {
			t.Fatal(err)
		}
	}
	one(&x.org, "INSERT INTO organizations(subdomain,name) VALUES($1::text,$1::text)", name)
	var agentUser uuid.UUID
	one(&x.user, "INSERT INTO users(display_name) VALUES('u')")
	one(&x.peer, "INSERT INTO users(display_name) VALUES('p')")
	one(&agentUser, "INSERT INTO users(display_name,kind) VALUES('a','agent')")
	for _, u := range []uuid.UUID{x.user, x.peer, agentUser} {
		if _, err := d.Owner.Exec(ctx, "INSERT INTO memberships VALUES($1,$2,'member')", x.org, u); err != nil {
			t.Fatal(err)
		}
	}
	one(&x.space, "INSERT INTO spaces(organization_id,key,slug,name,space_type,access) VALUES($1,'P','p','p','team','open')", x.org)
	one(&x.typ, "SELECT id FROM issue_types WHERE organization_id=$1 AND name='Task'", x.org) // seeded defaults
	one(&x.status, "SELECT id FROM issue_statuses WHERE organization_id=$1 AND name='To Do'", x.org)
	one(&x.issue, "INSERT INTO issues(organization_id,space_id,issue_number,title,type_id,status_id) VALUES($1,$2,9000,'t',$3,$4)", x.org, x.space, x.typ, x.status)
	one(&x.agent, "INSERT INTO agents(organization_id,user_id,runtime) VALUES($1,$2,'builtin_chat')", x.org, agentUser)
	one(&x.chat, "INSERT INTO chat_sessions(organization_id,owner_id,agent_id,channel) VALUES($1,$2,$3,'cli')", x.org, x.user, x.agent)
	if _, err := d.Owner.Exec(ctx, "INSERT INTO chat_messages(session_id,seq,role,content) VALUES($1,1,'user','{}')", x.chat); err != nil {
		t.Fatal(err)
	}
	return x
}

func as(d dbtest.DB, org, user uuid.UUID, sql string, args ...any) (int64, error) {
	var n int64
	err := db.InTenant(ctx, d.App, org, user, func(tx pgx.Tx, _ *store.Queries) error {
		tag, err := tx.Exec(ctx, sql, args...)
		n = tag.RowsAffected()
		return err
	})
	return n, err
}

func TestEveryTableIsProtected(t *testing.T) {
	d := dbtest.New(t)
	rows, err := d.Owner.Query(ctx, `SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace
		AND relkind='r' AND relname <> 'goose_db_version' AND NOT relrowsecurity`)
	if err != nil {
		t.Fatal(err)
	}
	if bare, err := pgx.CollectRows(rows, pgx.RowTo[string]); err != nil || len(bare) > 0 {
		t.Fatalf("tables without RLS: %v %v", bare, err)
	}
	// Every policy must also be executable (no recursion) and deny by default.
	rows, _ = d.Owner.Query(ctx, `SELECT relname FROM pg_class c WHERE relnamespace='public'::regnamespace AND relkind='r'
		AND has_table_privilege('app_tenant', oid, 'SELECT')`)
	tables, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || len(tables) < 85 {
		t.Fatalf("%d tables, %v", len(tables), err)
	}
	seed(t, d, "a")
	for _, tbl := range tables {
		var n int
		if err := d.App.QueryRow(ctx, "SELECT count(*) FROM "+pgx.Identifier{tbl}.Sanitize()).Scan(&n); err != nil || n != 0 {
			t.Errorf("%s without tenant: n=%d err=%v", tbl, n, err)
		}
	}
}

func TestTenantIsolation(t *testing.T) {
	d := dbtest.New(t)
	a, b := seed(t, d, "a"), seed(t, d, "b")

	for _, tbl := range []string{"organizations", "spaces", "issues", "memberships"} {
		col := "organization_id"
		if tbl == "organizations" {
			col = "id"
		}
		if n, err := as(d, a.org, a.user, "SELECT 1 FROM "+tbl+" WHERE "+col+"=$1", b.org); err != nil || n != 0 {
			t.Errorf("%s leaked: %d %v", tbl, n, err)
		}
		if n, err := as(d, a.org, a.user, "SELECT 1 FROM "+tbl+" WHERE "+col+"=$1", a.org); err != nil || n == 0 {
			t.Errorf("%s hides own rows: %d %v", tbl, n, err)
		}
	}
	if n, err := as(d, a.org, a.user, "UPDATE issues SET title='x' WHERE id=$1", b.issue); err != nil || n != 0 {
		t.Errorf("cross-tenant update: %d %v", n, err)
	}
	if n, err := as(d, a.org, a.user, "DELETE FROM issues WHERE id=$1", b.issue); err != nil || n != 0 {
		t.Errorf("cross-tenant delete: %d %v", n, err)
	}

	denied := []struct {
		name, sql string
		args      []any
	}{
		{"insert into other org", "INSERT INTO labels(organization_id,name) VALUES($1,'x')", []any{b.org}},
		{"move row to other org", "UPDATE issue_types SET organization_id=$1 WHERE id=$2", []any{b.org, a.typ}},
		{"comment on other org's issue", "INSERT INTO comments(issue_id,body_md) VALUES($1,'x')", []any{b.issue}},
		{"other org's type", "UPDATE issues SET type_id=$1 WHERE id=$2", []any{b.typ, a.issue}},
		{"other org's parent", "UPDATE issues SET parent_id=$1 WHERE id=$2", []any{b.issue, a.issue}},
		{"other org's assignee", "UPDATE issues SET assignee_id=$1 WHERE id=$2", []any{b.user, a.issue}},
		{"watch as outsider", "INSERT INTO watches VALUES($1,$2)", []any{a.issue, b.user}},
		{"read credentials", "SELECT password_hash FROM users", nil},
		{"read sessions", "SELECT * FROM auth_sessions", nil},
		{"read tokens", "SELECT * FROM api_tokens", nil},
		{"grant self a role", "UPDATE memberships SET role='owner'", nil},
	}
	for _, c := range denied {
		if _, err := as(d, a.org, a.user, c.sql, c.args...); !pgCode(err, "42501", "23503") {
			t.Errorf("%s: want rejection, got %v", c.name, err)
		}
	}

	allowed := []struct {
		sql  string
		args []any
	}{
		{"INSERT INTO comments(issue_id,body_md,author_id) VALUES($1,'x',$2)", []any{a.issue, a.user}},
		{"UPDATE issues SET assignee_id=$1 WHERE id=$2", []any{a.peer, a.issue}},
		{"INSERT INTO watches VALUES($1,$2)", []any{a.issue, a.user}},
		{"WITH s AS (INSERT INTO security_schemes(organization_id,name) VALUES($1,'s') RETURNING id) SELECT 1 FROM s", []any{a.org}},
		{"WITH w AS (INSERT INTO comments(issue_id,body_md,parent_id) SELECT issue_id,'re',id FROM comments WHERE issue_id=$1 RETURNING id) SELECT 1 FROM w", []any{a.issue}},
		{"DELETE FROM spaces WHERE id=$1", []any{a.space}}, // cascades
	}
	for _, c := range allowed {
		if n, err := as(d, a.org, a.user, c.sql, c.args...); err != nil || n == 0 {
			t.Errorf("%s: n=%d err=%v", c.sql, n, err)
		}
	}
}

func TestChatIsPrivateToOwner(t *testing.T) {
	d := dbtest.New(t)
	a := seed(t, d, "a")
	for _, c := range []struct {
		user uuid.UUID
		want int64
	}{{a.user, 1}, {a.peer, 0}} {
		for _, tbl := range []string{"chat_sessions", "chat_messages"} {
			if n, err := as(d, a.org, c.user, "SELECT 1 FROM "+tbl); err != nil || n != c.want {
				t.Errorf("%s: n=%d want=%d err=%v", tbl, n, c.want, err)
			}
		}
	}
	mem := `INSERT INTO memory_items(organization_id,scope,user_id,kind,title,body,token_count,trust,content_hash)
		VALUES($1,'user',$2,'preference','t','b',1,'user','\x01')`
	if _, err := as(d, a.org, a.user, mem, a.org, a.user); err != nil {
		t.Fatal(err)
	}
	if n, err := as(d, a.org, a.peer, "SELECT 1 FROM memory_items"); err != nil || n != 0 {
		t.Errorf("peer sees user memory: %d %v", n, err)
	}
	if _, err := as(d, a.org, a.peer, mem, a.org, a.user); !pgCode(err, "42501") {
		t.Errorf("peer wrote into user's memory: %v", err)
	}
}

func TestIssueNumbersAreUniqueUnderConcurrency(t *testing.T) {
	d := dbtest.New(t)
	a := seed(t, d, "a")
	const n = 40
	var wg sync.WaitGroup
	var mu sync.Mutex
	seen := map[int64]bool{}
	rollback := errors.New("rollback")
	for i := range n {
		wg.Go(func() {
			var num int64
			err := db.InTenant(ctx, d.App, a.org, a.user, func(_ pgx.Tx, q *store.Queries) error {
				r, err := q.AllocateIssueNumber(ctx, a.space)
				if err == nil && i%4 == 0 {
					return rollback
				}
				num = r.IssueNumber
				return err
			})
			if errors.Is(err, rollback) {
				return
			}
			if err != nil {
				t.Error(err)
				return
			}
			mu.Lock()
			defer mu.Unlock()
			if seen[num] {
				t.Errorf("duplicate %d", num)
			}
			seen[num] = true
		})
	}
	wg.Wait()
	for i := int64(1); i <= n*3/4; i++ {
		if !seen[i] {
			t.Errorf("gap at %d", i)
		}
	}
}

func TestCheckRestricted(t *testing.T) {
	d := dbtest.New(t)
	if db.CheckRestricted(ctx, d.Owner) == nil {
		t.Error("superuser accepted")
	}
	if err := db.CheckRestricted(ctx, d.App); err != nil {
		t.Error(err)
	}
	if err := db.CheckRestricted(ctx, d.Auth); err != nil {
		t.Error(err)
	}
}

func pgCode(err error, codes ...string) bool {
	var e *pgconn.PgError
	if !errors.As(err, &e) {
		return false
	}
	for _, c := range codes {
		if e.Code == c {
			return true
		}
	}
	return false
}

func TestPrivateSpaces(t *testing.T) {
	d := dbtest.New(t)
	a := seed(t, d, "a")
	one := func(sql string, args ...any) uuid.UUID {
		t.Helper()
		var id uuid.UUID
		if err := d.Owner.QueryRow(ctx, sql+" RETURNING id", args...).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	user := func(role string) uuid.UUID {
		id := one("INSERT INTO users(display_name) VALUES('x')")
		if _, err := d.Owner.Exec(ctx, "INSERT INTO memberships VALUES($1,$2,$3)", a.org, id, role); err != nil {
			t.Fatal(err)
		}
		return id
	}
	lead, viaUser, viaGroup, admin, outsider := user("member"), user("member"), user("member"), user("admin"), user("member")

	space := one("INSERT INTO spaces(organization_id,key,slug,name,space_type,access,lead_user_id) VALUES($1,'SEC','sec','Secret','team','private',$2)", a.org, lead)
	issue := one("INSERT INTO issues(organization_id,space_id,issue_number,title,type_id,status_id) SELECT $1,$2,1,'hidden',type_id,status_id FROM issues WHERE id=$3", a.org, space, a.issue)
	one("INSERT INTO comments(issue_id,body_md) VALUES($1,'c')", issue)
	role := one("INSERT INTO space_roles(organization_id,name) VALUES($1,'Developers')", a.org)
	one("INSERT INTO space_role_actors(space_id,role_id,user_id) VALUES($1,$2,$3)", space, role, viaUser)
	group := one("INSERT INTO groups(organization_id,name) VALUES($1,'g')", a.org)
	if _, err := d.Owner.Exec(ctx, "INSERT INTO group_members VALUES($1,$2)", group, viaGroup); err != nil {
		t.Fatal(err)
	}
	one("INSERT INTO space_role_actors(space_id,role_id,group_id) VALUES($1,$2,$3)", space, role, group)
	board := one("INSERT INTO boards(organization_id,space_id,name,type) VALUES($1,$2,'b','scrum')", a.org, space)
	one("INSERT INTO board_columns(board_id,name,position) VALUES($1,'Todo',0)", board)
	one("INSERT INTO sprints(organization_id,origin_board_id,name) VALUES($1,$2,'s1')", a.org, board)
	one("INSERT INTO space_versions(space_id,name) VALUES($1,'v1')", space)
	if _, err := d.Owner.Exec(ctx, "INSERT INTO issue_key_aliases VALUES($1,'OLD-1',$2)", a.org, issue); err != nil {
		t.Fatal(err)
	}

	hidden := []string{
		"SELECT 1 FROM issues WHERE space_id=$1",
		"SELECT 1 FROM comments c JOIN issues i ON i.id=c.issue_id WHERE i.space_id=$1",
		"SELECT 1 FROM boards WHERE space_id=$1",
		"SELECT 1 FROM board_columns c JOIN boards b ON b.id=c.board_id WHERE b.space_id=$1",
		"SELECT 1 FROM sprints s JOIN boards b ON b.id=s.origin_board_id WHERE b.space_id=$1",
		"SELECT 1 FROM space_versions WHERE space_id=$1",
		"SELECT 1 FROM space_role_actors WHERE space_id=$1",
	}
	for _, u := range []uuid.UUID{lead, viaUser, viaGroup, admin} {
		for _, sql := range hidden {
			if n, err := as(d, a.org, u, sql, space); err != nil || n == 0 {
				t.Errorf("member/admin cannot see: %s: %d %v", sql, n, err)
			}
		}
	}
	for _, sql := range hidden {
		if n, err := as(d, a.org, outsider, sql, space); err != nil || n != 0 {
			t.Errorf("outsider sees: %s: %d %v", sql, n, err)
		}
	}
	if n, err := as(d, a.org, outsider, "SELECT 1 FROM sprints WHERE name='s1'"); err != nil || n != 0 {
		t.Errorf("outsider sees sprint: %d %v", n, err)
	}
	if n, err := as(d, a.org, outsider, "SELECT 1 FROM issue_key_aliases WHERE key='OLD-1'"); err != nil || n != 0 {
		t.Errorf("outsider sees alias: %d %v", n, err)
	}
	// Name only: the space itself stays visible.
	if n, err := as(d, a.org, outsider, "SELECT name, key, lead_user_id FROM spaces WHERE id=$1", space); err != nil || n != 1 {
		t.Errorf("outsider cannot see the space name: %d %v", n, err)
	}
	// Outsiders cannot write into it, even blindly.
	for _, sql := range []string{
		"INSERT INTO boards(organization_id,space_id,name,type) VALUES((SELECT organization_id FROM spaces WHERE id=$1),$1,'x','kanban')",
		"INSERT INTO space_versions(space_id,name) VALUES($1,'x')",
	} {
		if _, err := as(d, a.org, outsider, sql, space); !pgCode(err, "42501", "23503") {
			t.Errorf("outsider wrote: %s: %v", sql, err)
		}
	}
	if _, err := as(d, a.org, outsider, "INSERT INTO comments(issue_id,body_md) VALUES($1,'x')", issue); !pgCode(err, "42501", "23503") {
		t.Errorf("outsider commented on hidden issue: %v", err)
	}
	for _, sql := range []string{"UPDATE spaces SET access='open' WHERE id=$1", "DELETE FROM spaces WHERE id=$1"} {
		if n, err := as(d, a.org, outsider, sql, space); err != nil || n != 0 {
			t.Errorf("outsider changed the space: %s: %d %v", sql, n, err)
		}
	}
	// Guests see open spaces only once they belong to them.
	guest := user("guest")
	if _, err := d.Owner.Exec(ctx, "UPDATE spaces SET access='open' WHERE id=$1", space); err != nil {
		t.Fatal(err)
	}
	if n, err := as(d, a.org, guest, "SELECT 1 FROM issues WHERE space_id=$1", space); err != nil || n != 0 {
		t.Errorf("guest sees open space: %d %v", n, err)
	}
	if n, err := as(d, a.org, outsider, "SELECT 1 FROM issues WHERE space_id=$1", space); err != nil || n == 0 {
		t.Errorf("member cannot see open space: %d %v", n, err)
	}
}

// Security levels hide single issues even from people who can see the space.
// As in Jira, org admins get no bypass: only the level's grantees see them.
func TestIssueSecurity(t *testing.T) {
	d := dbtest.New(t)
	a := seed(t, d, "a") // space P is open, so every member sees its issues
	one := func(sql string, args ...any) uuid.UUID {
		t.Helper()
		var id uuid.UUID
		if err := d.Owner.QueryRow(ctx, sql+" RETURNING id", args...).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	user := func(role string) uuid.UUID {
		id := one("INSERT INTO users(display_name) VALUES('x')")
		if _, err := d.Owner.Exec(ctx, "INSERT INTO memberships VALUES($1,$2,$3)", a.org, id, role); err != nil {
			t.Fatal(err)
		}
		return id
	}
	granted, inGroup, reporter, assignee, admin, other := user("member"), user("member"), user("member"), user("member"), user("admin"), user("member")
	scheme := one("INSERT INTO security_schemes(organization_id,name) VALUES($1,'s')", a.org)
	level := one("INSERT INTO security_levels(scheme_id,name) VALUES($1,'Staff')", scheme)
	group := one("INSERT INTO groups(organization_id,name) VALUES($1,'staff')", a.org)
	if _, err := d.Owner.Exec(ctx, "INSERT INTO group_members VALUES($1,$2)", group, inGroup); err != nil {
		t.Fatal(err)
	}
	one("INSERT INTO security_level_grants(level_id,grantee_type,grantee_id) VALUES($1,'user',$2)", level, granted)
	one("INSERT INTO security_level_grants(level_id,grantee_type,grantee_id) VALUES($1,'group',$2)", level, group)
	one("INSERT INTO security_level_grants(level_id,grantee_type) VALUES($1,'reporter')", level)
	one("INSERT INTO security_level_grants(level_id,grantee_type) VALUES($1,'assignee')", level)
	secret := one(`INSERT INTO issues(organization_id,space_id,issue_number,title,type_id,status_id,security_level_id,reporter_id,assignee_id)
		VALUES($1,$2,77,'secret',$3,$4,$5,$6,$7)`, a.org, a.space, a.typ, a.status, level, reporter, assignee)

	for _, u := range []uuid.UUID{granted, inGroup, reporter, assignee} {
		if n, err := as(d, a.org, u, "SELECT 1 FROM issues WHERE id=$1", secret); err != nil || n != 1 {
			t.Errorf("grantee cannot see secured issue: %d %v", n, err)
		}
	}
	for _, u := range []uuid.UUID{admin, other} {
		if n, err := as(d, a.org, u, "SELECT 1 FROM issues WHERE id=$1", secret); err != nil || n != 0 {
			t.Errorf("non-grantee sees secured issue: %d %v", n, err)
		}
		if n, err := as(d, a.org, u, "SELECT 1 FROM issues WHERE id=$1", a.issue); err != nil || n != 1 {
			t.Errorf("member cannot see an unsecured issue: %d %v", n, err)
		}
	}
	if n, err := as(d, a.org, other, "UPDATE issues SET title='x' WHERE id=$1", secret); err != nil || n != 0 {
		t.Errorf("non-grantee changed secured issue: %d %v", n, err)
	}
}
