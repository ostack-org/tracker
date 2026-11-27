package issues

import (
	"net/http"
	"strconv"

	identity "app/domain/identity"
	domain "app/domain/issues"
	"app/interfaces/http/httpx"
	"app/shared/apperr"
)

func (h handlers) listIssues(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	q := r.URL.Query()
	in := domain.ListFilter{Status: q.Get("status"), Category: q.Get("category"), Type: q.Get("type"),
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
	var in domain.NewIssue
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
	var in domain.Changes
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
	var in domain.TransitionRequest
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

func (h handlers) moveIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.MoveRequest
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Move(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}
