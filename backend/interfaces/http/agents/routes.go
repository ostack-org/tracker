// Package agents serves the status of coding agents working on issues.
package agents

import (
	"net/http"

	application "app/application/agents"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
)

func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/issues/{issue}/agent", scoped("issues:read", h.current))
	mux.Handle("PUT "+org+"/issues/{issue}/agent", scoped("issues:write", h.report))
	mux.Handle("GET "+org+"/agents/runs", scoped("issues:read", h.shown))
	mux.Handle("POST "+org+"/agents/heartbeat", scoped("issues:read", h.heartbeat))

}

type handlers struct{ svc *application.Service }

// current answers {"run": null} when no agent shows on the issue.
func (h handlers) current(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	run, err := h.svc.Current(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"run": run})
}

// shown answers {"runs": [...]}, each run with its issue's key.
func (h handlers) shown(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	runs, err := h.svc.Shown(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"runs": runs})
}

func (h handlers) report(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	run, err := h.svc.Report(r.Context(), m, r.PathValue("issue"), in.Status, in.Note)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"run": run})
}

func (h handlers) heartbeat(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.Heartbeat(r.Context(), m); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
