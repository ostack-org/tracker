// Command server is the API server.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"app/api"
	"app/infrastructure/config"
	"app/infrastructure/files/blob"
	db "app/infrastructure/postgres"
	"app/infrastructure/security"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stderr, nil)))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cmd := ""
	if len(os.Args) == 2 {
		cmd = os.Args[1]
	}
	var err error
	switch cmd {
	case "serve":
		err = serve(ctx)
	case "migrate":
		url := os.Getenv("MIGRATE_DATABASE_URL")
		if url == "" {
			err = errors.New("MIGRATE_DATABASE_URL is required")
		} else {
			err = db.Migrate(ctx, url)
		}
	default:
		fmt.Fprintln(os.Stderr, "usage: server serve|migrate")
		os.Exit(2)
	}
	if err != nil {
		slog.Error(cmd+" failed", "err", err)
		os.Exit(1)
	}
}

func serve(ctx context.Context) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	app, err := openPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer app.Close()
	authPool, err := openPool(ctx, cfg.AuthDatabaseURL)
	if err != nil {
		return err
	}
	defer authPool.Close()
	passwords, err := security.NewPasswords()
	if err != nil {
		return err
	}
	svc := api.NewIdentity(authPool, app, passwords, cfg.JWTSecret, cfg.AllowRegistration)
	handler := api.New(ctx, svc, app, blob.Dir(cfg.FilesDir))
	if cfg.WebDir != "" {
		if handler, err = api.WithWeb(handler, cfg.WebDir); err != nil {
			return err
		}
	}
	srv := &http.Server{Addr: cfg.Addr, Handler: handler,
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, IdleTimeout: 2 * time.Minute}
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	slog.Info("listening", "addr", cfg.Addr)
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		shut, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shut)
	}
}

func openPool(ctx context.Context, url string) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, err
	}
	if err := db.CheckRestricted(ctx, pool); err != nil {
		pool.Close()
		return nil, err
	}
	return pool, nil
}
