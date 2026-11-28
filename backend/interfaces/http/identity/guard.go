// Package identity serves identity's endpoints and authenticates requests for
// every context.
package identity

import (
	"net/http"
	"strings"
	"time"

	application "app/application/identity"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
	"app/shared/apperr"
)

// PrincipalHandler serves any authenticated caller; MemberHandler serves a
// member of the organization named in the path.
type (
	PrincipalHandler func(http.ResponseWriter, *http.Request, identity.Principal) error
	MemberHandler    func(http.ResponseWriter, *http.Request, identity.Member) error
)

// Guard authenticates requests.
type Guard struct {
	svc *application.Service
	lim limiter
}

func NewGuard(svc *application.Service) *Guard {
	return &Guard{svc: svc, lim: limiter{max: 20, window: time.Minute}}
}

// limited slows down guessing at the unauthenticated endpoints.
func (g *Guard) limited(next httpx.Func) http.Handler {
	return httpx.Func(func(w http.ResponseWriter, r *http.Request) error {
		if !g.lim.allow(remoteIP(r)) {
			w.Header().Set("Retry-After", "60")
			return httpx.Write(w, http.StatusTooManyRequests, map[string]string{"error": "too many attempts"})
		}
		return next(w, r)
	})
}

func (g *Guard) principal(next PrincipalHandler) http.Handler {
	return httpx.Func(func(w http.ResponseWriter, r *http.Request) error {
		bearer, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok {
			return apperr.ErrUnauthorized
		}
		p, err := g.svc.Authenticate(r.Context(), bearer)
		if err != nil {
			return err
		}
		if !p.IsSession() {
			p.Agent = identity.Agent(r.Header.Get(AgentHeader))
		}
		return next(w, r, p)
	})
}

// AgentHeader names the coding agent that uses an API token, so what it does
// is shown as that agent's work on the token owner's behalf.
const AgentHeader = "X-Agent"

func (g *Guard) session(next PrincipalHandler) http.Handler {
	return g.principal(func(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
		if !p.IsSession() {
			return apperr.ErrForbidden
		}
		return next(w, r, p)
	})
}

// Scoped serves members whose credentials carry the scope.
func (g *Guard) Scoped(scope string, next MemberHandler) http.Handler {
	return g.principal(func(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
		m, err := g.svc.Member(r.Context(), p, r.PathValue("org"))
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
func (g *Guard) Manage(next MemberHandler) http.Handler {
	return g.session(func(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
		m, err := g.svc.Member(r.Context(), p, r.PathValue("org"))
		if err != nil {
			return err
		}
		return next(w, r, m)
	})
}
