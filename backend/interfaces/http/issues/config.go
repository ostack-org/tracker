package issues

import (
	"context"
	"net/http"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

func (h handlers) issueConfig(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Config(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) createIssueType(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.TypeInput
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
	var in domain.TypeInput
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
	var in domain.PriorityInput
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
	var in domain.PriorityInput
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

// crud wires create, update and delete handlers for a config kind; delete
// takes the space as ?space=.
func crud[In any](create func(context.Context, identity.Member, In) (uuid.UUID, error),
	update func(context.Context, identity.Member, uuid.UUID, In) error,
	remove func(context.Context, identity.Member, string, uuid.UUID) error) [3]identityhttp.MemberHandler {
	var c, u, d identityhttp.MemberHandler
	c = func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		var in In
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
		id, err := create(r.Context(), m, in)
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusCreated, map[string]any{"id": id})
	}
	u = func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		id, err := pathID(r)
		if err != nil {
			return err
		}
		var in In
		if err := httpx.Read(w, r, &in); err != nil {
			return err
		}
		if err := update(r.Context(), m, id, in); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	}
	d = func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		id, err := pathID(r)
		if err != nil {
			return err
		}
		if err := remove(r.Context(), m, r.URL.Query().Get("space"), id); err != nil {
			return err
		}
		w.WriteHeader(http.StatusNoContent)
		return nil
	}
	return [3]identityhttp.MemberHandler{c, u, d}
}

func (h handlers) layout(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Layout(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) setLayout(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in struct {
		Items []domain.LayoutItem `json:"items"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if in.Items == nil {
		in.Items = []domain.LayoutItem{}
	}
	out, err := h.svc.SetLayout(r.Context(), m, r.URL.Query().Get("space"), in.Items)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

// resetLayout puts a space back on the organization's template.
func (h handlers) resetLayout(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	sp := r.URL.Query().Get("space")
	if sp == "" {
		return apperr.InvalidError("space is required")
	}
	out, err := h.svc.SetLayout(r.Context(), m, sp, nil)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}
