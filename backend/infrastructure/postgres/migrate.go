package postgres

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
)

//go:embed migrations/*.sql
var migrations embed.FS

// historyTable records what has run. It keeps the name and shape goose gave
// it, so installs migrated before this runner took over carry on from where
// they were.
const historyTable = "goose_db_version"

// migrationLock serialises runners started at once, such as two containers.
const migrationLock = 7_201_934_118

func migrationsFS() (fs.FS, error) { return fs.Sub(migrations, "migrations") }

// Migration is one numbered SQL file. Files are forward-only: the part after a
// `-- +goose Down` marker, if any, is ignored.
type Migration struct {
	Version int64
	Name    string
	SQL     string
}

var fileName = regexp.MustCompile(`^(\d+)_.*\.sql$`)

// loadMigrations reads the numbered .sql files in dir, in order.
func loadMigrations(dir fs.FS) ([]Migration, error) {
	files, err := fs.Glob(dir, "*.sql")
	if err != nil {
		return nil, err
	}
	var out []Migration
	seen := map[int64]string{}
	for _, name := range files {
		m := fileName.FindStringSubmatch(name)
		if m == nil {
			return nil, fmt.Errorf("migration %s: name must start with its number", name)
		}
		version, err := strconv.ParseInt(m[1], 10, 64)
		if err != nil || version < 1 {
			return nil, fmt.Errorf("migration %s: bad number", name)
		}
		if other, dup := seen[version]; dup {
			return nil, fmt.Errorf("migrations %s and %s share a number", other, name)
		}
		seen[version] = name
		body, err := fs.ReadFile(dir, name)
		if err != nil {
			return nil, err
		}
		out = append(out, Migration{Version: version, Name: name, SQL: forwardSQL(string(body))})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Version < out[j].Version })
	return out, nil
}

// forwardSQL is the part of a file that migrates up, without the marker
// comments. Postgres runs it as one multi-statement command, so function
// bodies and statements need no splitting here.
func forwardSQL(file string) string {
	var out []string
	for _, line := range strings.Split(file, "\n") {
		if marker, ok := strings.CutPrefix(strings.TrimSpace(line), "-- +goose"); ok {
			if strings.HasPrefix(strings.TrimSpace(marker), "Down") {
				break
			}
			continue
		}
		out = append(out, line)
	}
	return strings.Join(out, "\n")
}

// Migrate applies pending migrations, each in its own transaction. The URL must
// belong to the schema owner.
func Migrate(ctx context.Context, url string) error {
	all, err := migrationsFS()
	if err != nil {
		return err
	}
	pending, err := loadMigrations(all)
	if err != nil {
		return err
	}
	conn, err := pgx.Connect(ctx, url)
	if err != nil {
		return err
	}
	defer conn.Close(context.WithoutCancel(ctx))
	if _, err := conn.Exec(ctx, "SELECT pg_advisory_lock($1)", migrationLock); err != nil {
		return err
	}
	defer conn.Exec(context.WithoutCancel(ctx), "SELECT pg_advisory_unlock($1)", migrationLock) //nolint:errcheck

	if _, err := conn.Exec(ctx, `CREATE TABLE IF NOT EXISTS `+historyTable+` (
		id serial PRIMARY KEY, version_id bigint NOT NULL, is_applied boolean NOT NULL,
		tstamp timestamp NOT NULL DEFAULT now())`); err != nil {
		return err
	}
	// A version counts as applied when its latest row says so.
	rows, err := conn.Query(ctx, `SELECT version_id FROM (SELECT DISTINCT ON (version_id) version_id, is_applied
		FROM `+historyTable+` ORDER BY version_id, id DESC) latest WHERE is_applied`)
	if err != nil {
		return err
	}
	applied := map[int64]bool{}
	versions, err := pgx.CollectRows(rows, pgx.RowTo[int64])
	if err != nil {
		return err
	}
	for _, v := range versions {
		applied[v] = true
	}
	for _, m := range pending {
		if applied[m.Version] {
			continue
		}
		err := pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
			if _, err := tx.Exec(ctx, m.SQL); err != nil {
				return err
			}
			_, err := tx.Exec(ctx, `INSERT INTO `+historyTable+` (version_id, is_applied) VALUES ($1, true)`, m.Version)
			return err
		})
		if err != nil {
			return fmt.Errorf("migration %s: %w", m.Name, err)
		}
	}
	return nil
}
