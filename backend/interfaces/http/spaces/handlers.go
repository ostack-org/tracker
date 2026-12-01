// Package spaces serves the endpoints of spaces and groups.
package spaces

import (
	"context"
	"net/http"

	"github.com/google/uuid"

	application "app/application/spaces"
	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

// Routes registers the space and group endpoints. guard authenticates.
func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/groups", scoped("org:read", h.groups))
	mux.Handle("POST "+org+"/groups", guard.Manage(h.createGroup))
	mux.Handle("POST "+org+"/groups/{id}/members", guard.Manage(h.addGroupMember))
	mux.Handle("DELETE "+org+"/groups/{id}/members/{user}", guard.Manage(h.removeGroupMember))

	const space = org + "/spaces/{key}"
	mux.Handle("GET "+org+"/spaces", scoped("spaces:read", h.listSpaces))
	mux.Handle("POST "+org+"/spaces", scoped("spaces:write", h.createSpace))
	mux.Handle("GET "+space, scoped("spaces:read", h.getSpace))
	mux.Handle("PATCH "+space, scoped("spaces:write", h.updateSpace))
	mux.Handle("POST "+space+"/archive", scoped("spaces:write", h.archiveSpace(true)))
	mux.Handle("POST "+space+"/restore", scoped("spaces:write", h.archiveSpace(false)))
	mux.Handle("POST "+space+"/join", scoped("spaces:write", h.membership(h.svc.Join)))
	mux.Handle("POST "+space+"/leave", scoped("spaces:write", h.membership(h.svc.Leave)))
	mux.Handle("GET "+space+"/members", scoped("spaces:read", h.spaceMembers))
	mux.Handle("POST "+space+"/members", scoped("spaces:write", h.addSpaceMember))
	mux.Handle("PATCH "+space+"/members/{id}", scoped("spaces:write", h.setMemberRole))
	mux.Handle("DELETE "+space+"/members/{id}", scoped("spaces:write", h.removeSpaceMember))
}

type handlers struct{ svc *application.Service }

func (h handlers) listSpaces(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.List(r.Context(), m, r.URL.Query().Get("archived") == "true")
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"spaces": out})
}

func (h handlers) createSpace(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in spaces.NewSpace
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Create(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) getSpace(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Get(r.Context(), m, r.PathValue("key"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) updateSpace(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in spaces.Changes
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Update(r.Context(), m, r.PathValue("key"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) archiveSpace(archived bool) identityhttp.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		if err := h.svc.SetArchived(r.Context(), m, r.PathValue("key"), archived); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	}
}

// membership joins or leaves the space, answering with it as the caller now sees it.
func (h handlers) membership(change func(context.Context, identity.Member, string) (spaces.Space, error)) identityhttp.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		out, err := change(r.Context(), m, r.PathValue("key"))
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusOK, out)
	}
}

func (h handlers) spaceMembers(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Members(r.Context(), m, r.PathValue("key"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"members": out})
}

func (h handlers) addSpaceMember(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in spaces.NewMember
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.AddMember(r.Context(), m, r.PathValue("key"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h handlers) setMemberRole(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return apperr.ErrNotFound
	}
	var in struct {
		Role string `json:"role"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.SetMemberRole(r.Context(), m, r.PathValue("key"), id, in.Role); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) removeSpaceMember(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return apperr.ErrNotFound
	}
	if err := h.svc.RemoveMember(r.Context(), m, r.PathValue("key"), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) groups(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Groups(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"groups": out})
}

func (h handlers) createGroup(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Name string `json:"name"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.CreateGroup(r.Context(), m, in.Name)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h handlers) addGroupMember(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	group, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return apperr.ErrNotFound
	}
	var in struct {
		UserID uuid.UUID `json:"user_id"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.SetGroupMember(r.Context(), m, group, in.UserID, true); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) removeGroupMember(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	group, err1 := uuid.Parse(r.PathValue("id"))
	user, err2 := uuid.Parse(r.PathValue("user"))
	if err1 != nil || err2 != nil {
		return apperr.ErrNotFound
	}
	if err := h.svc.SetGroupMember(r.Context(), m, group, user, false); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
