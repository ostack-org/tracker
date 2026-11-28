// Package memory serves team memory: browsing and managing it in the web app,
// and recalling it from coding agents over MCP.
package memory

import (
	"context"
	"net/http"
	"strconv"

	"github.com/google/uuid"

	application "app/application/memory"
	identity "app/domain/identity"
	domain "app/domain/memory"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const base = "/v1/orgs/{org}/memory"
	mux.Handle("GET "+base, scoped("memory:read", h.list))
	mux.Handle("POST "+base, scoped("memory:write", h.remember))
	mux.Handle("POST "+base+"/proposals", scoped("memory:write", h.propose))
	mux.Handle("POST "+base+"/{id}/approve", scoped("memory:write", h.approve))
	mux.Handle("POST "+base+"/search", scoped("memory:read", h.search))
	mux.Handle("POST "+base+"/open", scoped("memory:read", h.open))
	mux.Handle("GET "+base+"/core", scoped("memory:read", h.core))
	mux.Handle("GET "+base+"/{id}", scoped("memory:read", h.get))
	mux.Handle("PATCH "+base+"/{id}", scoped("memory:write", h.update))
	mux.Handle("DELETE "+base+"/{id}", scoped("memory:write", h.forget))
}

type handlers struct{ svc *application.Service }

func id(r *http.Request) (uuid.UUID, error) {
	v, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return uuid.Nil, apperr.ErrNotFound
	}
	return v, nil
}

// list answers {"memories": [...]}, filtered by q, space, scope and tier;
// state=candidate lists memory waiting for approval.
func (h handlers) list(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	out, err := h.svc.List(r.Context(), m, application.Query{Text: q.Get("q"), Space: q.Get("space"),
		Scope: q.Get("scope"), Tier: q.Get("tier"), State: q.Get("state"), Limit: limit})
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"memories": out})
}

// search answers {"hits": [...]}: at most five, with snippets, within the search budget.
func (h handlers) search(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Query string `json:"query"`
		Space string `json:"space"`
		Scope string `json:"scope"`
		Limit int    `json:"limit"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if in.Query == "" {
		return apperr.InvalidError("query is required")
	}
	hits, err := h.svc.Search(r.Context(), m, application.Query{Text: in.Query, Space: in.Space, Scope: in.Scope, Limit: in.Limit})
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"hits": hits})
}

// open answers {"memories": [...], "left_out": n} within max_tokens.
func (h handlers) open(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		IDs       []uuid.UUID `json:"ids"`
		MaxTokens int         `json:"max_tokens"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, left, err := h.svc.Open(r.Context(), m, in.IDs, in.MaxTokens)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"memories": out, "left_out": left})
}

// core answers the core memory a session in ?space= starts with, and its token count.
func (h handlers) core(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Core(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

// remember answers 201 with the new memory, or 200 with the same one kept
// before, and the active memories it may contradict.
func (h handlers) remember(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	return h.keep(w, r, m, h.svc.Remember)
}

// propose keeps a candidate memory, recalled only once a person approves it.
func (h handlers) propose(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	return h.keep(w, r, m, h.svc.Propose)
}

type keeper func(context.Context, identity.Member, domain.Input) (application.Kept, error)

func (h handlers) keep(w http.ResponseWriter, r *http.Request, m identity.Member, fn keeper) error {
	var in domain.Input
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	kept, err := fn(r.Context(), m, in)
	if err != nil {
		return err
	}
	code := http.StatusOK
	if kept.Fresh {
		code = http.StatusCreated
	}
	return httpx.Write(w, code, map[string]any{"memory": kept.Memory, "duplicate": !kept.Fresh,
		"conflicts": kept.Conflicts})
}

func (h handlers) approve(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	v, err := id(r)
	if err != nil {
		return err
	}
	mem, err := h.svc.Approve(r.Context(), m, v)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, mem)
}

func (h handlers) get(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	v, err := id(r)
	if err != nil {
		return err
	}
	mem, err := h.svc.Get(r.Context(), m, v)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, mem)
}

func (h handlers) update(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	v, err := id(r)
	if err != nil {
		return err
	}
	var ch domain.Change
	if err := httpx.Read(w, r, &ch); err != nil {
		return err
	}
	mem, err := h.svc.Update(r.Context(), m, v, ch)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, mem)
}

func (h handlers) forget(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	v, err := id(r)
	if err != nil {
		return err
	}
	if err := h.svc.Forget(r.Context(), m, v); err != nil {
		return err
	}
	return httpx.NoContent(w)
}
