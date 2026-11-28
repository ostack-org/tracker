package issues

import (
	"net/http"

	identity "app/domain/identity"
	domain "app/domain/issues"
	"app/interfaces/http/httpx"
)

// workflows lists the organization's workflows and, with ?space=, the space's
// own and its scheme.
func (h handlers) workflows(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Workflows(r.Context(), m, r.URL.Query().Get("space"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) setDefaultWorkflow(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.SetDefaultWorkflow(r.Context(), m, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h handlers) setWorkflowScheme(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in domain.WorkflowScheme
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.SetWorkflowScheme(r.Context(), m, r.PathValue("key"), in); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}
