// Package api is the composition root: it connects every context's use cases to
// their adapters and assembles the HTTP API.
package api

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	boardsapp "app/application/boards"
	documentsapp "app/application/documents"
	identityapp "app/application/identity"
	issuesapp "app/application/issues"
	projectsapp "app/application/projects"
	spacesapp "app/application/spaces"
	"app/cli"
	"app/domain/identity"
	"app/infrastructure/files"
	"app/infrastructure/files/blob"
	boardspg "app/infrastructure/postgres/boards"
	documentspg "app/infrastructure/postgres/documents"
	identitypg "app/infrastructure/postgres/identity"
	issuespg "app/infrastructure/postgres/issues"
	projectspg "app/infrastructure/postgres/projects"
	spacespg "app/infrastructure/postgres/spaces"
	"app/infrastructure/security"
	boardshttp "app/interfaces/http/boards"
	documentshttp "app/interfaces/http/documents"
	identityhttp "app/interfaces/http/identity"
	issueshttp "app/interfaces/http/issues"
	projectshttp "app/interfaces/http/projects"
	spaceshttp "app/interfaces/http/spaces"
)

// NewIdentity builds the identity use cases. auth is the pool that may read
// credentials, tenant the one bound by row-level security, and secret signs
// access tokens.
func NewIdentity(auth, tenant *pgxpool.Pool, secret []byte, allowRegistration bool) (*identityapp.Service, error) {
	passwords, err := security.NewPasswords()
	if err != nil {
		return nil, err
	}
	return identityapp.New(identitypg.New(auth, tenant), passwords, security.JWT{Secret: secret}, security.Secrets{}, allowRegistration), nil
}

// New builds the router. id serves identity and authenticates every request;
// app is the tenant pool that the other contexts run on; dir holds attachments.
func New(id *identityapp.Service, app *pgxpool.Pool, dir blob.Dir) http.Handler {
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

	guard := identityhttp.NewGuard(id)
	guard.Routes(mux)
	spaceshttp.Routes(mux, guard, spacesapp.New(spacespg.New(app)))
	issues := issuesapp.New(issuespg.New(app), files.New(dir))
	issueshttp.Routes(mux, guard, issues)
	boardshttp.Routes(mux, guard, boardsapp.New(boardspg.New(app), issues))
	documentshttp.Routes(mux, guard, documentsapp.New(documentspg.New(app)))
	projectshttp.Routes(mux, guard, projectsapp.New(projectspg.New(app)))

	// Remote MCP for hosted agents. The guard turns away a bad token before any
	// MCP traffic; every tool call is then checked again by the route it uses.
	remote := cli.RemoteHandler(mux)
	mux.Handle("POST /v1/orgs/{org}/mcp", guard.Scoped("issues:read",
		func(w http.ResponseWriter, r *http.Request, _ identity.Member) error {
			remote.ServeHTTP(w, r)
			return nil
		}))
	return mux
}
