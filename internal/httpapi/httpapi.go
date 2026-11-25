// Package httpapi exposes the JSON API.
package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"syncroom/internal/auth"
	"syncroom/internal/db"
	"syncroom/internal/store"
)

type api struct {
	auth *auth.Service
	app  *pgxpool.Pool
	lim  limiter
}

type handler func(http.ResponseWriter, *http.Request) error
type authed func(http.ResponseWriter, *http.Request, auth.Principal) error
type membered func(http.ResponseWriter, *http.Request, auth.Member) error

func New(a *auth.Service, app *pgxpool.Pool) http.Handler {
	s := &api{auth: a, app: app, lim: limiter{max: 20, window: time.Minute}}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	mux.HandleFunc("GET /readyz", s.ready)

	mux.Handle("POST /v1/auth/register", s.limited(s.register))
	mux.Handle("POST /v1/auth/login", s.limited(s.login))
	mux.Handle("POST /v1/auth/refresh", s.limited(s.refresh))
	mux.Handle("POST /v1/auth/logout", s.session(s.logout))
	mux.Handle("GET /v1/me", s.principal(s.me))
	mux.Handle("POST /v1/orgs", s.session(s.createOrg))
	mux.Handle("POST /v1/invites/accept", s.session(s.acceptInvite))

	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/members", s.scoped("org:read", s.members))
	mux.Handle("POST "+org+"/invites", s.manage(s.invite))
	mux.Handle("POST "+org+"/agents", s.manage(s.createAgent))
	mux.Handle("POST "+org+"/tokens", s.manage(s.createToken))
	mux.Handle("GET "+org+"/tokens", s.manage(s.listTokens))
	mux.Handle("DELETE "+org+"/tokens/{id}", s.manage(s.revokeToken))
	return mux
}

// --- middleware ---

func (h handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		writeErr(w, r, err)
	}
}

func (s *api) limited(next handler) http.Handler {
	return handler(func(w http.ResponseWriter, r *http.Request) error {
		ip, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			ip = r.RemoteAddr
		}
		if !s.lim.allow(ip) {
			w.Header().Set("Retry-After", "60")
			return write(w, http.StatusTooManyRequests, map[string]string{"error": "too many attempts"})
		}
		return next(w, r)
	})
}

func (s *api) principal(next authed) http.Handler {
	return handler(func(w http.ResponseWriter, r *http.Request) error {
		bearer, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok {
			return auth.ErrUnauthorized
		}
		p, err := s.auth.Authenticate(r.Context(), bearer)
		if err != nil {
			return err
		}
		return next(w, r, p)
	})
}

func (s *api) session(next authed) http.Handler {
	return s.principal(func(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
		if !p.IsSession() {
			return auth.ErrForbidden
		}
		return next(w, r, p)
	})
}

func (s *api) scoped(scope string, next membered) http.Handler {
	return s.principal(func(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
		m, err := s.auth.Member(r.Context(), p, r.PathValue("org"))
		if err != nil {
			return err
		}
		if !p.Can(scope) {
			return auth.ErrForbidden
		}
		return next(w, r, m)
	})
}

// manage is for identity operations, which API tokens can never perform.
func (s *api) manage(next membered) http.Handler {
	return s.session(func(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
		m, err := s.auth.Member(r.Context(), p, r.PathValue("org"))
		if err != nil {
			return err
		}
		return next(w, r, m)
	})
}

// --- handlers ---

func (s *api) ready(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := s.app.Ping(ctx); err != nil {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *api) register(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email       string `json:"email"`
		Password    string `json:"password"`
		DisplayName string `json:"display_name"`
		InviteToken string `json:"invite_token"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	id, err := s.auth.Register(r.Context(), in.Email, in.Password, in.DisplayName, in.InviteToken)
	if err != nil {
		return err
	}
	return write(w, http.StatusCreated, map[string]any{"id": id})
}

func (s *api) login(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	t, err := s.auth.Login(r.Context(), in.Email, in.Password)
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, t)
}

func (s *api) refresh(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	t, err := s.auth.Refresh(r.Context(), in.RefreshToken)
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, t)
}

func (s *api) logout(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
	if err := s.auth.Logout(r.Context(), p); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *api) me(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
	u, orgs, err := s.auth.Profile(r.Context(), p)
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, map[string]any{"user": u, "organizations": orgs, "scopes": p.Scopes})
}

func (s *api) createOrg(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
	var in struct {
		Subdomain string `json:"subdomain"`
		Name      string `json:"name"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	if err := s.auth.CreateOrganization(r.Context(), p, in.Subdomain, in.Name); err != nil {
		return err
	}
	return write(w, http.StatusCreated, in)
}

func (s *api) acceptInvite(w http.ResponseWriter, r *http.Request, p auth.Principal) error {
	var in struct {
		Token string `json:"token"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	org, err := s.auth.AcceptInvite(r.Context(), p, in.Token)
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, map[string]string{"organization": org})
}

func (s *api) members(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	var out []store.ListMembersRow
	err := db.InTenant(r.Context(), s.app, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) (err error) {
		out, err = q.ListMembers(r.Context())
		return err
	})
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, map[string]any{"members": out})
}

func (s *api) invite(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	var in struct {
		Email string `json:"email"`
		Role  string `json:"role"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	t, err := s.auth.Invite(r.Context(), m, in.Email, in.Role)
	if err != nil {
		return err
	}
	return write(w, http.StatusCreated, map[string]string{"token": t})
}

func (s *api) createAgent(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	var in struct {
		Name    string `json:"name"`
		Runtime string `json:"runtime"`
	}
	if err := read(w, r, &in); err != nil {
		return err
	}
	id, err := s.auth.CreateAgent(r.Context(), m, in.Name, in.Runtime)
	if err != nil {
		return err
	}
	return write(w, http.StatusCreated, map[string]any{"id": id})
}

func (s *api) createToken(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	in := struct {
		Name          string     `json:"name"`
		Scopes        []string   `json:"scopes"`
		AgentID       *uuid.UUID `json:"agent_id"`
		ExpiresInDays int        `json:"expires_in_days"`
	}{ExpiresInDays: 90}
	if err := read(w, r, &in); err != nil {
		return err
	}
	id, t, err := s.auth.CreateAPIToken(r.Context(), m, in.Name, in.Scopes, in.AgentID, in.ExpiresInDays)
	if err != nil {
		return err
	}
	return write(w, http.StatusCreated, map[string]any{"id": id, "token": t})
}

func (s *api) listTokens(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	t, err := s.auth.ListAPITokens(r.Context(), m)
	if err != nil {
		return err
	}
	return write(w, http.StatusOK, map[string]any{"tokens": t})
}

func (s *api) revokeToken(w http.ResponseWriter, r *http.Request, m auth.Member) error {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return auth.ErrNotFound
	}
	if err := s.auth.RevokeAPIToken(r.Context(), m, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// --- JSON helpers ---

func read(w http.ResponseWriter, r *http.Request, v any) error {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	d.DisallowUnknownFields()
	if d.Decode(v) != nil {
		return auth.InvalidError("invalid JSON body")
	}
	return nil
}

func write(w http.ResponseWriter, code int, v any) error {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v) // the client is gone; nothing left to report
	return nil
}

func writeErr(w http.ResponseWriter, r *http.Request, err error) {
	code, msg := http.StatusInternalServerError, "internal error"
	var invalid auth.InvalidError
	switch {
	case errors.As(err, &invalid):
		code, msg = http.StatusBadRequest, invalid.Error()
	case errors.Is(err, auth.ErrUnauthorized):
		code, msg = http.StatusUnauthorized, err.Error()
	case errors.Is(err, auth.ErrForbidden):
		code, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, auth.ErrNotFound):
		code, msg = http.StatusNotFound, err.Error()
	case errors.Is(err, auth.ErrConflict):
		code, msg = http.StatusConflict, err.Error()
	default:
		slog.ErrorContext(r.Context(), "request failed", "method", r.Method, "path", r.URL.Path, "err", err)
	}
	_ = write(w, code, map[string]string{"error": msg})
}

// limiter is a fixed-window, per-process limit. Multiple replicas or a reverse
// proxy need a shared limit in front (the remote address is the proxy's).
type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	start  time.Time
	hits   map[string]int
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if now := time.Now(); now.Sub(l.start) > l.window {
		l.start, l.hits = now, map[string]int{}
	}
	l.hits[key]++
	return l.hits[key] <= l.max
}
