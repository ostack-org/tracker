package identity

import (
	"net/http"

	"github.com/google/uuid"

	application "app/application/identity"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
	"app/shared/apperr"
)

// Routes registers identity's endpoints.
func (h *Guard) Routes(mux *http.ServeMux) {
	mux.Handle("POST /v1/auth/register", h.limited(h.register))
	mux.Handle("POST /v1/auth/login", h.limited(h.login))
	mux.Handle("POST /v1/auth/refresh", h.limited(h.refresh))
	mux.Handle("POST /v1/auth/logout", h.session(h.logout))
	mux.Handle("GET /v1/me", h.principal(h.me))
	mux.Handle("POST /v1/orgs", h.session(h.createOrg))
	mux.Handle("POST /v1/invites/accept", h.session(h.acceptInvite))
	h.setupRoutes(mux)

	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/members", h.Scoped("org:read", h.members))
	mux.Handle("POST "+org+"/invites", h.Manage(h.invite))
	mux.Handle("POST "+org+"/agents", h.Manage(h.createAgent))
	mux.Handle("POST "+org+"/tokens", h.Manage(h.createToken))
	mux.Handle("GET "+org+"/tokens", h.Manage(h.listTokens))
	mux.Handle("DELETE "+org+"/tokens/{id}", h.Manage(h.revokeToken))
}

// --- handlers ---

func (h *Guard) register(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Email       string `json:"email"`
		Password    string `json:"password"`
		DisplayName string `json:"display_name"`
		InviteToken string `json:"invite_token"`
		LinkToken   string `json:"invite_link"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.Register(r.Context(), application.Registration{Email: in.Email, Password: in.Password,
		DisplayName: in.DisplayName, InviteToken: in.InviteToken, LinkToken: in.LinkToken})
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h *Guard) login(w http.ResponseWriter, r *http.Request) error {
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

func (h *Guard) refresh(w http.ResponseWriter, r *http.Request) error {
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

func (h *Guard) logout(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
	if err := h.svc.Logout(r.Context(), p); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *Guard) me(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
	u, orgs, err := h.svc.Profile(r.Context(), p)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"user": u, "organizations": orgs, "scopes": p.Scopes})
}

func (h *Guard) createOrg(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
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

func (h *Guard) acceptInvite(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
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

func (h *Guard) members(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Members(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"members": out})
}

func (h *Guard) invite(w http.ResponseWriter, r *http.Request, m identity.Member) error {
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

func (h *Guard) createAgent(w http.ResponseWriter, r *http.Request, m identity.Member) error {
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

func (h *Guard) createToken(w http.ResponseWriter, r *http.Request, m identity.Member) error {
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

func (h *Guard) listTokens(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	t, err := h.svc.ListAPITokens(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"tokens": t})
}

func (h *Guard) revokeToken(w http.ResponseWriter, r *http.Request, m identity.Member) error {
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
