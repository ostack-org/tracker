package identity

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"app/platform/apperr"
	"app/platform/db"
	"app/platform/db/store"
	"app/platform/httpx"
)

// PrincipalHandler serves any authenticated caller; MemberHandler serves a
// member of the organization named in the path.
type (
	PrincipalHandler func(http.ResponseWriter, *http.Request, Principal) error
	MemberHandler    func(http.ResponseWriter, *http.Request, Member) error
)

// HTTP authenticates requests for every context and serves identity's own
// endpoints. app is the tenant pool, for reads that go through RLS.
type HTTP struct {
	svc *Service
	app *pgxpool.Pool
	lim limiter
}

func NewHTTP(svc *Service, app *pgxpool.Pool) *HTTP {
	return &HTTP{svc: svc, app: app, lim: limiter{max: 20, window: time.Minute}}
}

func (h *HTTP) Routes(mux *http.ServeMux) {
	mux.Handle("POST /v1/auth/register", h.limited(h.register))
	mux.Handle("POST /v1/auth/login", h.limited(h.login))
	mux.Handle("POST /v1/auth/refresh", h.limited(h.refresh))
	mux.Handle("POST /v1/auth/logout", h.session(h.logout))
	mux.Handle("GET /v1/me", h.principal(h.me))
	mux.Handle("POST /v1/orgs", h.session(h.createOrg))
	mux.Handle("POST /v1/invites/accept", h.session(h.acceptInvite))

	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/members", h.Scoped("org:read", h.members))
	mux.Handle("POST "+org+"/invites", h.Manage(h.invite))
	mux.Handle("POST "+org+"/agents", h.Manage(h.createAgent))
	mux.Handle("POST "+org+"/tokens", h.Manage(h.createToken))
	mux.Handle("GET "+org+"/tokens", h.Manage(h.listTokens))
	mux.Handle("DELETE "+org+"/tokens/{id}", h.Manage(h.revokeToken))
}

// --- middleware ---

func (h *HTTP) limited(next httpx.Func) http.Handler {
	return httpx.Func(func(w http.ResponseWriter, r *http.Request) error {
		ip, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			ip = r.RemoteAddr
		}
		if !h.lim.allow(ip) {
			w.Header().Set("Retry-After", "60")
			return httpx.Write(w, http.StatusTooManyRequests, map[string]string{"error": "too many attempts"})
		}
		return next(w, r)
	})
}

func (h *HTTP) principal(next PrincipalHandler) http.Handler {
	return httpx.Func(func(w http.ResponseWriter, r *http.Request) error {
		bearer, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok {
			return apperr.ErrUnauthorized
		}
		p, err := h.svc.Authenticate(r.Context(), bearer)
		if err != nil {
			return err
		}
		return next(w, r, p)
	})
}

func (h *HTTP) session(next PrincipalHandler) http.Handler {
	return h.principal(func(w http.ResponseWriter, r *http.Request, p Principal) error {
		if !p.IsSession() {
			return apperr.ErrForbidden
		}
		return next(w, r, p)
	})
}

func (h *HTTP) Scoped(scope string, next MemberHandler) http.Handler {
	return h.principal(func(w http.ResponseWriter, r *http.Request, p Principal) error {
		m, err := h.svc.Member(r.Context(), p, r.PathValue("org"))
		if err != nil {
			return err
		}
		if !p.Can(scope) {
			return apperr.ErrForbidden
		}
		return next(w, r, m)
	})
}

// Manage is for identity operations, which API tokens can never perform.
func (h *HTTP) Manage(next MemberHandler) http.Handler {
	return h.session(func(w http.ResponseWriter, r *http.Request, p Principal) error {
		m, err := h.svc.Member(r.Context(), p, r.PathValue("org"))
		if err != nil {
			return err
		}
		return next(w, r, m)
	})
}

// --- handlers ---

func (h *HTTP) register(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email       string `json:"email"`
		Password    string `json:"password"`
		DisplayName string `json:"display_name"`
		InviteToken string `json:"invite_token"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.Register(r.Context(), in.Email, in.Password, in.DisplayName, in.InviteToken)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h *HTTP) login(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	t, err := h.svc.Login(r.Context(), in.Email, in.Password)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, t)
}

func (h *HTTP) refresh(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	t, err := h.svc.Refresh(r.Context(), in.RefreshToken)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, t)
}

func (h *HTTP) logout(w http.ResponseWriter, r *http.Request, p Principal) error {
	if err := h.svc.Logout(r.Context(), p); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *HTTP) me(w http.ResponseWriter, r *http.Request, p Principal) error {
	u, orgs, err := h.svc.Profile(r.Context(), p)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"user": u, "organizations": orgs, "scopes": p.Scopes})
}

func (h *HTTP) createOrg(w http.ResponseWriter, r *http.Request, p Principal) error {
	var in struct {
		Subdomain string `json:"subdomain"`
		Name      string `json:"name"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.CreateOrganization(r.Context(), p, in.Subdomain, in.Name); err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, in)
}

func (h *HTTP) acceptInvite(w http.ResponseWriter, r *http.Request, p Principal) error {
	var in struct {
		Token string `json:"token"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	org, err := h.svc.AcceptInvite(r.Context(), p, in.Token)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]string{"organization": org})
}

func (h *HTTP) members(w http.ResponseWriter, r *http.Request, m Member) error {
	var out []store.ListMembersRow
	err := db.InTenant(r.Context(), h.app, m.OrgID, m.UserID, func(_ pgx.Tx, q *store.Queries) (err error) {
		out, err = q.ListMembers(r.Context())
		return err
	})
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"members": out})
}

func (h *HTTP) invite(w http.ResponseWriter, r *http.Request, m Member) error {
	var in struct {
		Email string `json:"email"`
		Role  string `json:"role"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	t, err := h.svc.Invite(r.Context(), m, in.Email, in.Role)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]string{"token": t})
}

func (h *HTTP) createAgent(w http.ResponseWriter, r *http.Request, m Member) error {
	var in struct {
		Name    string `json:"name"`
		Runtime string `json:"runtime"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.CreateAgent(r.Context(), m, in.Name, in.Runtime)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h *HTTP) createToken(w http.ResponseWriter, r *http.Request, m Member) error {
	in := struct {
		Name          string     `json:"name"`
		Scopes        []string   `json:"scopes"`
		AgentID       *uuid.UUID `json:"agent_id"`
		ExpiresInDays int        `json:"expires_in_days"`
	}{ExpiresInDays: 90}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, t, err := h.svc.CreateAPIToken(r.Context(), m, in.Name, in.Scopes, in.AgentID, in.ExpiresInDays)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id, "token": t})
}

func (h *HTTP) listTokens(w http.ResponseWriter, r *http.Request, m Member) error {
	t, err := h.svc.ListAPITokens(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"tokens": t})
}

func (h *HTTP) revokeToken(w http.ResponseWriter, r *http.Request, m Member) error {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return apperr.ErrNotFound
	}
	if err := h.svc.RevokeAPIToken(r.Context(), m, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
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
