// Package api assembles the HTTP API from every bounded context.
package api

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"app/boards"
	"app/documents"
	"app/identity"
	"app/issues"
	"app/platform/blob"
	"app/projects"
	"app/spaces"
)

// New builds the router. id serves identity and authenticates every request;
// app is the tenant pool that the other contexts run on; files holds
// attachments.
func New(id *identity.Service, app *pgxpool.Pool, files blob.Dir) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := app.Ping(ctx); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})

	guard := identity.NewHTTP(id, app)
	guard.Routes(mux)
	spaces.Routes(mux, guard, spaces.New(app))
	is := issues.New(app, files)
	issues.Routes(mux, guard, is)
	boards.Routes(mux, guard, boards.New(app, is))
	documents.Routes(mux, guard, documents.New(app))
	projects.Routes(mux, guard, projects.New(app))
	return mux
}
