// Package documents serves the endpoints of documents and their groups.
package documents

import (
	"net/http"

	"github.com/google/uuid"

	application "app/application/documents"
	documents "app/domain/documents"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

// Routes registers documents and their groups under a space.
func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const space = "/v1/orgs/{org}/spaces/{key}"
	const doc, group = space + "/documents/{id}", space + "/document-groups/{id}"
	mux.Handle("GET "+space+"/documents", scoped("issues:read", h.list))
	mux.Handle("POST "+space+"/documents", scoped("issues:write", h.create))
	mux.Handle("GET "+doc, scoped("issues:read", h.get))
	mux.Handle("PATCH "+doc, scoped("issues:write", h.update))
	mux.Handle("DELETE "+doc, scoped("issues:write", h.delete))
	mux.Handle("POST "+space+"/document-groups", scoped("issues:write", h.createGroup))
	mux.Handle("PATCH "+group, scoped("issues:write", h.updateGroup))
	mux.Handle("DELETE "+group, scoped("issues:write", h.deleteGroup))
	mux.Handle("PUT "+space+"/documents-tab", scoped("issues:write", h.setTab))
}

type handlers struct{ svc *application.Service }

func id(r *http.Request) (uuid.UUID, error) {
	v, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return v, apperr.ErrNotFound
	}
	return v, nil
}

func (h handlers) list(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.List(r.Context(), m, r.PathValue("key"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) create(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in documents.Draft
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Create(r.Context(), m, r.PathValue("key"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	d, err := id(r)
	if err != nil {
		return err
	}
	out, err := h.svc.Get(r.Context(), m, r.PathValue("key"), d)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) update(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	d, err := id(r)
	if err != nil {
		return err
	}
	var in documents.Changes
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Update(r.Context(), m, r.PathValue("key"), d, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) delete(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	d, err := id(r)
	if err != nil {
		return err
	}
	if err := h.svc.Delete(r.Context(), m, r.PathValue("key"), d); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) createGroup(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Name string `json:"name"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.CreateGroup(r.Context(), m, r.PathValue("key"), in.Name)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) updateGroup(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	g, err := id(r)
	if err != nil {
		return err
	}
	var in documents.GroupChanges
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.UpdateGroup(r.Context(), m, r.PathValue("key"), g, in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) deleteGroup(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	g, err := id(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteGroup(r.Context(), m, r.PathValue("key"), g); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) setTab(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Enabled bool `json:"enabled"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.SetTab(r.Context(), m, r.PathValue("key"), in.Enabled); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
