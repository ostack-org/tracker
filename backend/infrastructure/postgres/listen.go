package postgres

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/shared/live"
)

// Channel is where the notify_change trigger announces committed changes.
const Channel = "syncroom_changes"

// Listen hands every change the database announces to hub until ctx ends,
// reconnecting when the connection drops.
func Listen(ctx context.Context, pool *pgxpool.Pool, hub *live.Hub) {
	for ctx.Err() == nil {
		if err := listen(ctx, pool, hub); err != nil && ctx.Err() == nil {
			slog.Warn("listening for changes", "err", err)
			select {
			case <-ctx.Done():
			case <-time.After(2 * time.Second):
			}
		}
	}
}

func listen(ctx context.Context, pool *pgxpool.Pool, hub *live.Hub) error {
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return err
	}
	// The connection has a LISTEN on it: close it rather than return it to the pool.
	pc := conn.Hijack()
	defer pc.Close(context.Background())
	if _, err := pc.Exec(ctx, "LISTEN "+Channel); err != nil {
		return err
	}
	for {
		n, err := pc.WaitForNotification(ctx)
		if err != nil {
			return err
		}
		var c struct {
			Org, Space, Issue uuid.UUID
			Key, Kind         string
		}
		if json.Unmarshal([]byte(n.Payload), &c) == nil {
			hub.Publish(live.Change{Org: c.Org, Space: c.Space, Issue: c.Issue, Key: c.Key, Kind: c.Kind})
		}
	}
}
