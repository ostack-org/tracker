package identity

import (
	"context"
	"errors"
	"io"
	"net/http"

	application "app/application/identity"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
)

// setupRoutes registers first-run setup, invite links and logos.
func (h *Guard) setupRoutes(mux *http.ServeMux) {
	mux.Handle("GET /v1/setup", httpx.Func(h.setupStatus))
	mux.Handle("POST /v1/setup", h.limited(h.start(h.svc.SetUp)))
	mux.Handle("POST /v1/signup", h.limited(h.start(h.svc.SignUp)))
	mux.Handle("GET /v1/invite-links/{token}", h.limited(h.openInviteLink))
	mux.Handle("POST /v1/invite-links/{token}/join", h.session(h.joinWithLink))
	mux.Handle("GET /v1/logos/{sha}", httpx.Func(h.logo))

	const org = "/v1/orgs/{org}"
	mux.Handle("PATCH "+org, h.Manage(h.renameOrg))
	mux.Handle("PUT "+org+"/logo", h.Manage(h.setLogo))
	mux.Handle("DELETE "+org+"/logo", h.Manage(h.deleteLogo))
	mux.Handle("GET "+org+"/invite-link", h.Manage(h.inviteLink))
	mux.Handle("POST "+org+"/invite-link", h.Manage(h.createInviteLink))
	mux.Handle("DELETE "+org+"/invite-link", h.Manage(h.revokeInviteLink))
}

func (h *Guard) setupStatus(w http.ResponseWriter, r *http.Request) error {
	needed, err := h.svc.SetupNeeded(r.Context())
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]bool{"needed": needed, "signup": h.svc.SignupOpen()})
}

// start serves first-run setup and sign-up, which take the same account and
// organization and answer with the session and the organization's subdomain.
func (h *Guard) start(use func(context.Context, application.Setup) (identity.Tokens, string, error)) httpx.Func {
	return func(w http.ResponseWriter, r *http.Request) error {
		var in struct {
			Email        string `json:"email"`
			Password     string `json:"password"`
			DisplayName  string `json:"display_name"`
			Organization string `json:"organization"`
			Subdomain    string `json:"subdomain"`
		}
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
		t, org, err := use(r.Context(), application.Setup(in))
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusCreated, map[string]any{"tokens": t, "organization": org})
	}
}

func (h *Guard) openInviteLink(w http.ResponseWriter, r *http.Request) error {
	link, err := h.svc.OpenInviteLink(r.Context(), r.PathValue("token"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, link)
}

func (h *Guard) joinWithLink(w http.ResponseWriter, r *http.Request, p identity.Principal) error {
	org, err := h.svc.JoinWithLink(r.Context(), p, r.PathValue("token"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]string{"organization": org})
}

func (h *Guard) logo(w http.ResponseWriter, r *http.Request) error {
	l, err := h.svc.Logo(r.Context(), r.PathValue("sha"))
	if err != nil {
		return err
	}
	w.Header().Set("Content-Type", l.ContentType)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, err = w.Write(l.Data)
	return err
}

func (h *Guard) renameOrg(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Name string `json:"name"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.RenameOrganization(r.Context(), m, in.Name); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// setLogo takes the image as the request body.
func (h *Guard) setLogo(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, identity.MaxLogoBytes+1))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		data, err = make([]byte, identity.MaxLogoBytes+1), nil // NewLogo refuses it by size
	}
	if err != nil {
		return err
	}
	sha, err := h.svc.SetLogo(r.Context(), m, data)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]string{"logo": sha})
}

func (h *Guard) deleteLogo(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.DeleteLogo(r.Context(), m); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *Guard) inviteLink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	link, err := h.svc.InviteLink(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"link": link})
}

func (h *Guard) createInviteLink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	token, link, err := h.svc.CreateInviteLink(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"token": token, "link": link})
}

func (h *Guard) revokeInviteLink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.RevokeInviteLink(r.Context(), m); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
