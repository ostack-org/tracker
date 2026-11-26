package issues

import (
	"app/platform/apperr"
	"app/platform/httpx"
	"net/http"
	"strconv"

	"github.com/google/uuid"

	"app/identity"
)

// Routes registers the issue and issue-configuration endpoints.
func Routes(mux *http.ServeMux, guard *identity.HTTP, svc *Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/issue-config", scoped("issues:read", h.issueConfig))
	mux.Handle("POST "+org+"/issue-types", scoped("spaces:write", h.createIssueType))
	mux.Handle("PATCH "+org+"/issue-types/{id}", scoped("spaces:write", h.updateIssueType))
	mux.Handle("DELETE "+org+"/issue-types/{id}", scoped("spaces:write", h.deleteIssueType))
	mux.Handle("POST "+org+"/priorities", scoped("spaces:write", h.createPriority))
	mux.Handle("PATCH "+org+"/priorities/{id}", scoped("spaces:write", h.updatePriority))
	mux.Handle("DELETE "+org+"/priorities/{id}", scoped("spaces:write", h.deletePriority))

	const space, issue = org + "/spaces/{key}", org + "/issues/{issue}"
	mux.Handle("GET "+space+"/issues", scoped("issues:read", h.listIssues))
	mux.Handle("POST "+space+"/issues", scoped("issues:write", h.createIssue))
	mux.Handle("GET "+issue, scoped("issues:read", h.getIssue))
	mux.Handle("PATCH "+issue, scoped("issues:write", h.updateIssue))
	mux.Handle("DELETE "+issue, scoped("issues:write", h.deleteIssue))
	mux.Handle("GET "+issue+"/transitions", scoped("issues:read", h.issueTransitions))
	mux.Handle("POST "+issue+"/transitions", scoped("issues:write", h.transitionIssue))
	mux.Handle("GET "+issue+"/history", scoped("issues:read", h.issueHistory))
}

type handlers struct{ svc *Service }

func (h handlers) issueConfig(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Config(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func pathID(r *http.Request) (uuid.UUID, error) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return id, apperr.ErrNotFound
	}
	return id, nil
}

func (h handlers) createIssueType(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in TypeInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.CreateType(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h handlers) updateIssueType(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var in TypeInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.UpdateType(r.Context(), m, id, in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) deleteIssueType(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteType(r.Context(), m, r.URL.Query().Get("space"), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) createPriority(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in PriorityInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	id, err := h.svc.CreatePriority(r.Context(), m, in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
}

func (h handlers) updatePriority(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var in PriorityInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.UpdatePriority(r.Context(), m, id, in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) deletePriority(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeletePriority(r.Context(), m, r.URL.Query().Get("space"), id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) listIssues(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	q := r.URL.Query()
	in := ListInput{Status: q.Get("status"), Category: q.Get("category"), Type: q.Get("type"),
		Assignee: q.Get("assignee"), Parent: q.Get("parent")}
	if v := q.Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			return apperr.InvalidError("limit must be a number")
		}
		in.Limit = n
	}
	if v := q.Get("before"); v != "" {
		n, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			return apperr.InvalidError("before must be a number")
		}
		in.Before = n
	}
	out, next, err := h.svc.List(r.Context(), m, r.PathValue("key"), in)
	if err != nil {
		return err
	}
	body := map[string]any{"issues": out}
	if next > 0 {
		body["next"] = strconv.FormatInt(next, 10)
	}
	return httpx.Write(w, http.StatusOK, body)
}

func (h handlers) createIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	key := r.Header.Get("Idempotency-Key")
	if len(key) > 255 {
		return apperr.InvalidError("Idempotency-Key is at most 255 characters")
	}
	var in CreateInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, replayed, err := h.svc.Create(r.Context(), m, r.PathValue("key"), key, in)
	if err != nil {
		return err
	}
	code := http.StatusCreated
	if replayed {
		w.Header().Set("Idempotent-Replayed", "true")
		code = http.StatusOK
	}
	return httpx.Write(w, code, out)
}

func (h handlers) getIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Get(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) updateIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in UpdateInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Update(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) deleteIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	if err := h.svc.Delete(r.Context(), m, r.PathValue("issue")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) issueTransitions(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Transitions(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"transitions": out})
}

func (h handlers) transitionIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in TransitionInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Transition(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) issueHistory(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.History(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"history": out})
}
