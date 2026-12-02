package postgres

import (
	"context"
	"os"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/jackc/pgx/v5"

	"app/shared/uuid"
)

func TestForwardSQLKeepsOnlyTheUpPart(t *testing.T) {
	got := forwardSQL(`-- Forward-only.
-- +goose Up
CREATE TABLE a (id int);
-- +goose StatementBegin
CREATE FUNCTION f() RETURNS int LANGUAGE sql AS $$ SELECT 1; $$;
-- +goose StatementEnd
-- +goose Down
DROP TABLE a;
`)
	if strings.Contains(got, "goose") || strings.Contains(got, "DROP") ||
		!strings.Contains(got, "CREATE TABLE a") || !strings.Contains(got, "SELECT 1;") {
		t.Fatalf("got %q", got)
	}
}

func TestLoadMigrationsOrdersByNumber(t *testing.T) {
	dir := fstest.MapFS{
		"00010_b.sql": {Data: []byte("SELECT 10;")},
		"00002_a.sql": {Data: []byte("SELECT 2;")},
		"notes.txt":   {Data: []byte("ignored")},
	}
	got, err := loadMigrations(dir)
	if err != nil || len(got) != 2 || got[0].Version != 2 || got[1].Version != 10 {
		t.Fatalf("got %+v, %v", got, err)
	}
	for name, bad := range map[string]fstest.MapFS{
		"no number":        {"init.sql": {Data: []byte("x")}},
		"duplicate number": {"001_a.sql": {Data: []byte("x")}, "1_b.sql": {Data: []byte("x")}},
	} {
		if _, err := loadMigrations(bad); err == nil {
			t.Errorf("%s was accepted", name)
		}
	}
}

func TestEveryEmbeddedMigrationLoads(t *testing.T) {
	all, err := migrationsFS()
	if err != nil {
		t.Fatal(err)
	}
	got, err := loadMigrations(all)
	if err != nil || len(got) == 0 {
		t.Fatalf("%d migrations, %v", len(got), err)
	}
	for i, m := range got {
		if m.Version != int64(i+1) {
			t.Errorf("%s: numbers must run 1, 2, 3… without gaps", m.Name)
		}
		if strings.Contains(m.SQL, "+goose") {
			t.Errorf("%s keeps a marker", m.Name)
		}
	}
}

// Migrate is safe to run again. It reads the history table goose wrote, where
// a later row can mark a version as no longer applied.
func TestMigrateAgainAndFromGooseHistory(t *testing.T) {
	admin := os.Getenv("TEST_DATABASE_URL")
	if admin == "" {
		t.Skip("TEST_DATABASE_URL not set; use make test")
	}
	ctx := context.Background()
	name := "t_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	conn, err := pgx.Connect(ctx, admin)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(ctx)
	if _, err := conn.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	defer conn.Exec(ctx, "DROP DATABASE "+name+" WITH (FORCE)") //nolint:errcheck
	url := admin[:strings.LastIndex(admin, "/")+1] + name

	for range 2 {
		if err := Migrate(ctx, url); err != nil {
			t.Fatal(err)
		}
	}
	all, _ := migrationsFS()
	want, _ := loadMigrations(all)
	db, err := pgx.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close(ctx)
	var n int
	if err := db.QueryRow(ctx, `SELECT count(*) FROM goose_db_version WHERE is_applied AND version_id > 0`).Scan(&n); err != nil || n != len(want) {
		t.Fatalf("%d migrations recorded of %d, %v", n, len(want), err)
	}

	// A version the history marks as rolled back runs again; the others don't.
	last := want[len(want)-1]
	if _, err := db.Exec(ctx, `INSERT INTO goose_db_version (version_id, is_applied) VALUES ($1, false)`, last.Version); err != nil {
		t.Fatal(err)
	}
	err = Migrate(ctx, url)
	if err == nil || !strings.Contains(err.Error(), last.Name) {
		t.Fatalf("only %s should have run again, and failed on its own tables: %v", last.Name, err)
	}
}
