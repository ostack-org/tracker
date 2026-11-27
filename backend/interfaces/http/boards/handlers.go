// Package boards serves boards, sprints, ranking and search.
package boards

import (
	"net/http"
	"strings"

	"github.com/google/uuid"

	application "app/application/boards"
	domain "app/domain/boards"
	identity "app/domain/identity"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

// Routes registers boards, sprints, the backlog and ranking.
func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	const board, sprint = org + "/boards/{id}", org + "/sprints/{id}"
	mux.Handle("GET "+org+"/boards", scoped("issues:read", h.list))
	mux.Handle("POST "+org+"/boards", scoped("issues:write", h.create))
	mux.Handle("GET "+board, scoped("issues:read", h.get))
	mux.Handle("PATCH "+board, scoped("spaces:write", h.update))
	mux.Handle("DELETE "+board, scoped("spaces:write", h.delete))
	mux.Handle("PUT "+board+"/columns", scoped("spaces:write", h.setColumns))
	mux.Handle("GET "+board+"/cards", scoped("issues:read", h.cards))
	mux.Handle("POST "+board+"/move", scoped("issues:write", h.move))
	mux.Handle("GET "+board+"/backlog", scoped("issues:read", h.backlog))
	mux.Handle("POST "+board+"/backlog/issues", scoped("issues:write", h.toBacklog))
	mux.Handle("GET "+board+"/sprints", scoped("issues:read", h.sprints))
	mux.Handle("POST "+board+"/sprints", scoped("issues:write", h.createSprint))
	mux.Handle("PATCH "+sprint, scoped("issues:write", h.updateSprint))
	mux.Handle("DELETE "+sprint, scoped("issues:write", h.deleteSprint))
	mux.Handle("POST "+sprint+"/start", scoped("issues:write", h.startSprint))
	mux.Handle("POST "+sprint+"/complete", scoped("issues:write", h.completeSprint))
	mux.Handle("POST "+sprint+"/issues", scoped("issues:write", h.addToSprint))
	mux.Handle("POST "+org+"/rank", scoped("issues:write", h.rank))
	mux.Handle("POST "+org+"/search", scoped("issues:read", h.search))
}

func (h handlers) search(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.SearchRequest
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Search(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

type handlers struct{ svc *application.Service }

func id(r *http.Request) (uuid.UUID, error) {
	v, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return v, apperr.ErrNotFound
	}
	return v, nil
}

type keys struct {
	Issues []string `json:"issues"`
}

func (h handlers) list(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.List(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"boards": out})
}

func (h handlers) create(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.NewBoard
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Create(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	out, err := h.svc.Get(r.Context(), m, b)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) update(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var in domain.Changes
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Update(r.Context(), m, b, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) delete(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	if err := h.svc.Delete(r.Context(), m, b); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) setColumns(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var in struct {
		Columns []domain.ColumnInput `json:"columns"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.SetColumns(r.Context(), m, b, in.Columns)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) cards(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var sp *uuid.UUID
	if v := r.URL.Query().Get("sprint"); v != "" {
		s, err := uuid.Parse(v)
		if err != nil {
			return apperr.InvalidError("sprint must be a UUID")
		}
		sp = &s
	}
	out, err := h.svc.Cards(r.Context(), m, b, sp)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) move(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var in domain.MoveCard
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Move(r.Context(), m, b, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) backlog(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	out, err := h.svc.Backlog(r.Context(), m, b)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) toBacklog(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var in keys
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.ToBacklog(r.Context(), m, b, in.Issues); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) sprints(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var states []string
	if v := r.URL.Query().Get("state"); v != "" {
		states = strings.Split(v, ",")
	}
	out, err := h.svc.Sprints(r.Context(), m, b, states)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"sprints": out})
}

func (h handlers) createSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	b, err := id(r)
	if err != nil {
		return err
	}
	var in domain.SprintInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.CreateSprint(r.Context(), m, b, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) updateSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	s, err := id(r)
	if err != nil {
		return err
	}
	var in domain.SprintInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.UpdateSprint(r.Context(), m, s, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) deleteSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	s, err := id(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteSprint(r.Context(), m, s); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) startSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	s, err := id(r)
	if err != nil {
		return err
	}
	var in domain.SprintInput
	if r.ContentLength != 0 {
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
	}
	out, err := h.svc.StartSprint(r.Context(), m, s, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) completeSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	s, err := id(r)
	if err != nil {
		return err
	}
	var in domain.Completion
	if r.ContentLength != 0 {
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
	}
	out, err := h.svc.CompleteSprint(r.Context(), m, s, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) addToSprint(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	s, err := id(r)
	if err != nil {
		return err
	}
	var in keys
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.AddToSprint(r.Context(), m, s, in.Issues); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) rank(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.RankRequest
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.Rank(r.Context(), m, in); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
