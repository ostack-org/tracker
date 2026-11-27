// Package dbtest gives each test a migrated, throwaway database.
package dbtest

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	db "app/infrastructure/postgres"
)

type DB struct{ Owner, App, Auth *pgxpool.Pool }

func New(t *testing.T) DB {
	t.Helper()
	admin := os.Getenv("TEST_DATABASE_URL")
	if admin == "" {
		if os.Getenv("CI") != "" {
			t.Fatal("TEST_DATABASE_URL is required in CI")
		}
		t.Skip("TEST_DATABASE_URL not set; use make test")
	}
	ctx := context.Background()
	name := "t_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	conn, err := pgx.Connect(ctx, admin)
	must(t, err)
	_, err = conn.Exec(ctx, "CREATE DATABASE "+name)
	must(t, err)
	t.Cleanup(func() {
		_, err := conn.Exec(ctx, "DROP DATABASE "+name+" WITH (FORCE)")
		conn.Close(ctx)
		if err != nil {
			t.Error(err)
		}
	})
	url := admin[:strings.LastIndex(admin, "/")+1] + name
	must(t, db.Migrate(ctx, url))
	return DB{pool(t, url, ""), pool(t, url, "app_tenant"), pool(t, url, "app_identity")}
}

func pool(t *testing.T, url, role string) *pgxpool.Pool {
	cfg, err := pgxpool.ParseConfig(url)
	must(t, err)
	if role != "" {
		cfg.ConnConfig.RuntimeParams["role"] = role
	}
	p, err := pgxpool.NewWithConfig(context.Background(), cfg)
	must(t, err)
	t.Cleanup(p.Close)
	return p
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
