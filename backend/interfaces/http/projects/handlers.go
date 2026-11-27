// Package projects serves projects, milestones, initiatives and their updates.
package projects

import (
	"net/http"

	"github.com/google/uuid"

	application "app/application/projects"
	identity "app/domain/identity"
	domain "app/domain/projects"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

// Routes registers projects, milestones, initiatives and their updates.
// {id} takes an id or a name.
func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	const p = org + "/projects/{id}"
	mux.Handle("GET "+org+"/projects", scoped("issues:read", h.listProjects))
	mux.Handle("POST "+org+"/projects", scoped("issues:write", h.createProject))
	mux.Handle("GET "+p, scoped("issues:read", h.getProject))
	mux.Handle("PATCH "+p, scoped("issues:write", h.updateProject))
	mux.Handle("DELETE "+p, scoped("issues:write", h.deleteProject))
	mux.Handle("GET "+p+"/items", scoped("issues:read", h.items))
	mux.Handle("POST "+p+"/milestones", scoped("issues:write", h.saveMilestone(false)))
	mux.Handle("PATCH "+p+"/milestones/{mid}", scoped("issues:write", h.saveMilestone(true)))
	mux.Handle("DELETE "+p+"/milestones/{mid}", scoped("issues:write", h.deleteMilestone))
	mux.Handle("GET "+p+"/updates", scoped("issues:read", h.updates(application.OfProject)))
	mux.Handle("POST "+p+"/updates", scoped("issues:write", h.postUpdate(application.OfProject)))

	const n = org + "/initiatives/{id}"
	mux.Handle("GET "+org+"/initiatives", scoped("issues:read", h.listInitiatives))
	mux.Handle("POST "+org+"/initiatives", scoped("issues:write", h.createInitiative))
	mux.Handle("GET "+n, scoped("issues:read", h.getInitiative))
	mux.Handle("PATCH "+n, scoped("issues:write", h.updateInitiative))
	mux.Handle("DELETE "+n, scoped("issues:write", h.deleteInitiative))
	mux.Handle("GET "+n+"/updates", scoped("issues:read", h.updates(application.OfInitiative)))
	mux.Handle("POST "+n+"/updates", scoped("issues:write", h.postUpdate(application.OfInitiative)))

	mux.Handle("DELETE "+org+"/updates/{uid}", scoped("issues:write", h.deleteUpdate))
}

type handlers struct{ svc *application.Service }

func pathID(r *http.Request, key string) (uuid.UUID, error) {
	id, err := uuid.Parse(r.PathValue(key))
	if err != nil {
		return id, apperr.ErrNotFound
	}
	return id, nil
}

func (h handlers) listProjects(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	q := r.URL.Query()
	out, err := h.svc.ListProjects(r.Context(), m, application.ListFilter{Status: q.Get("status"), Initiative: q.Get("initiative")})
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"projects": out})
}

func (h handlers) createProject(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.ProjectChanges
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.CreateProject(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) getProject(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.GetProject(r.Context(), m, r.PathValue("id"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) updateProject(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.ProjectChanges
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.UpdateProject(r.Context(), m, r.PathValue("id"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) deleteProject(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.DeleteProject(r.Context(), m, r.PathValue("id")); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) items(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Items(r.Context(), m, r.PathValue("id"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"items": out})
}

func (h handlers) saveMilestone(existing bool) identityhttp.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		var in domain.MilestoneChanges
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
		var mid *uuid.UUID
		code := http.StatusCreated
		if existing {
			id, err := pathID(r, "mid")
			if err != nil {
				return err
			}
			mid, code = &id, http.StatusOK
		}
		out, err := h.svc.SaveMilestone(r.Context(), m, r.PathValue("id"), mid, in)
		if err != nil {
			return err
		}
		return httpx.Write(w, code, out)
	}
}

func (h handlers) deleteMilestone(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	mid, err := pathID(r, "mid")
	if err != nil {
		return err
	}
	if err := h.svc.DeleteMilestone(r.Context(), m, r.PathValue("id"), mid); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) updates(kind application.Kind) identityhttp.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		out, err := h.svc.Updates(r.Context(), m, kind, r.PathValue("id"))
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusOK, map[string]any{"updates": out})
	}
}

func (h handlers) postUpdate(kind application.Kind) identityhttp.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		var in domain.NewUpdate
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
		out, err := h.svc.PostUpdate(r.Context(), m, kind, r.PathValue("id"), in)
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusCreated, out)
	}
}

func (h handlers) deleteUpdate(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r, "uid")
	if err != nil {
		return err
	}
	if err := h.svc.DeleteUpdate(r.Context(), m, id); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) listInitiatives(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.ListInitiatives(r.Context(), m, r.URL.Query().Get("status"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"initiatives": out})
}

func (h handlers) createInitiative(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.InitiativeChanges
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.CreateInitiative(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) getInitiative(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.GetInitiative(r.Context(), m, r.PathValue("id"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) updateInitiative(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.InitiativeChanges
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.UpdateInitiative(r.Context(), m, r.PathValue("id"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) deleteInitiative(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.DeleteInitiative(r.Context(), m, r.PathValue("id")); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
