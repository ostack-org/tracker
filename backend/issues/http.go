package issues

import (
	"app/platform/apperr"
	"app/platform/httpx"
	"context"
	"io"
	"mime"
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
	for path, crud := range map[string][3]identity.MemberHandler{
		"/statuses": crud(svc.CreateStatus, svc.UpdateStatus, svc.DeleteStatus),
		"/fields":   crud(svc.CreateField, svc.UpdateField, svc.DeleteField),
	} {
		mux.Handle("POST "+org+path, scoped("spaces:write", crud[0]))
		mux.Handle("PATCH "+org+path+"/{id}", scoped("spaces:write", crud[1]))
		mux.Handle("DELETE "+org+path+"/{id}", scoped("spaces:write", crud[2]))
	}
	mux.Handle("GET "+org+"/field-layout", scoped("issues:read", h.layout))
	mux.Handle("PUT "+org+"/field-layout", scoped("spaces:write", h.setLayout))
	mux.Handle("DELETE "+org+"/field-layout", scoped("spaces:write", h.resetLayout))

	const space, issue = org + "/spaces/{key}", org + "/issues/{issue}"
	mux.Handle("GET "+space+"/issues", scoped("issues:read", h.listIssues))
	mux.Handle("POST "+space+"/issues", scoped("issues:write", h.createIssue))
	mux.Handle("GET "+issue, scoped("issues:read", h.getIssue))
	mux.Handle("PATCH "+issue, scoped("issues:write", h.updateIssue))
	mux.Handle("DELETE "+issue, scoped("issues:write", h.deleteIssue))
	mux.Handle("GET "+issue+"/transitions", scoped("issues:read", h.issueTransitions))
	mux.Handle("POST "+issue+"/transitions", scoped("issues:write", h.transitionIssue))
	mux.Handle("GET "+issue+"/history", scoped("issues:read", h.issueHistory))
	mux.Handle("POST "+issue+"/move", scoped("issues:write", h.moveIssue))

	mux.Handle("GET "+org+"/link-types", scoped("issues:read", h.linkTypes))
	mux.Handle("GET "+issue+"/links", scoped("issues:read", h.links))
	mux.Handle("POST "+issue+"/links", scoped("issues:write", h.link))
	mux.Handle("DELETE "+issue+"/links/{id}", scoped("issues:write", h.unlink))
	mux.Handle("POST "+issue+"/remote-links", scoped("issues:write", h.addRemoteLink))
	mux.Handle("DELETE "+issue+"/remote-links/{id}", scoped("issues:write", h.deleteRemoteLink))

	mux.Handle("GET "+issue+"/comments", scoped("issues:read", h.comments))
	mux.Handle("POST "+issue+"/comments", scoped("issues:write", h.addComment))
	mux.Handle("PATCH "+issue+"/comments/{id}", scoped("issues:write", h.updateComment))
	mux.Handle("DELETE "+issue+"/comments/{id}", scoped("issues:write", h.deleteComment))

	mux.Handle("PUT "+issue+"/vote", scoped("issues:write", h.vote(true)))
	mux.Handle("DELETE "+issue+"/vote", scoped("issues:write", h.vote(false)))
	mux.Handle("GET "+issue+"/watchers", scoped("issues:read", h.watchers))
	mux.Handle("PUT "+issue+"/watchers", scoped("issues:write", h.watch(true)))
	mux.Handle("DELETE "+issue+"/watchers", scoped("issues:write", h.watch(false)))

	mux.Handle("GET "+issue+"/attachments", scoped("issues:read", h.attachments))
	mux.Handle("POST "+issue+"/attachments", scoped("issues:write", h.attach))
	mux.Handle("GET "+org+"/attachments/{id}", scoped("issues:read", h.download))
	mux.Handle("DELETE "+org+"/attachments/{id}", scoped("issues:write", h.deleteAttachment))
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

func (h handlers) moveIssue(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in MoveInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Move(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) linkTypes(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.LinkTypes(r.Context(), m)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"link_types": out})
}

func (h handlers) links(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Links(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, out)
}

func (h handlers) link(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in LinkInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.Link(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) unlink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.Unlink(r.Context(), m, r.PathValue("issue"), id); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) addRemoteLink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in RemoteLinkInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.AddRemoteLink(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) deleteRemoteLink(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteRemoteLink(r.Context(), m, r.PathValue("issue"), id); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func pageParams(r *http.Request, def int32) (limit, offset int32, err error) {
	limit = def
	if v := r.URL.Query().Get("limit"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 100 {
			return 0, 0, apperr.InvalidError("limit must be 1-100")
		}
		limit = int32(n)
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 0 {
			return 0, 0, apperr.InvalidError("offset must be a non-negative integer")
		}
		offset = int32(n)
	}
	return limit, offset, nil
}

func (h handlers) comments(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	limit, offset, err := pageParams(r, 50)
	if err != nil {
		return err
	}
	out, err := h.svc.Comments(r.Context(), m, r.PathValue("issue"), limit, offset)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"comments": out})
}

func (h handlers) addComment(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	var in CommentInput
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	out, err := h.svc.AddComment(r.Context(), m, r.PathValue("issue"), in)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) updateComment(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	var in struct {
		Body string `json:"body"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if err := h.svc.UpdateComment(r.Context(), m, r.PathValue("issue"), id, in.Body); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) deleteComment(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteComment(r.Context(), m, r.PathValue("issue"), id); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

func (h handlers) vote(on bool) identity.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		out, err := h.svc.Vote(r.Context(), m, r.PathValue("issue"), on)
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusOK, out)
	}
}

func (h handlers) watchers(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Watchers(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"watchers": out})
}

// watch acts on the caller, or on ?user= (space administrators only).
func (h handlers) watch(on bool) identity.MemberHandler {
	return func(w http.ResponseWriter, r *http.Request, m identity.Member) error {
		var user *uuid.UUID
		if v := r.URL.Query().Get("user"); v != "" {
			id, err := uuid.Parse(v)
			if err != nil {
				return apperr.InvalidError("user must be a UUID")
			}
			user = &id
		}
		out, err := h.svc.Watch(r.Context(), m, r.PathValue("issue"), user, on)
		if err != nil {
			return err
		}
		return httpx.Write(w, http.StatusOK, out)
	}
}

func (h handlers) attachments(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	out, err := h.svc.Attachments(r.Context(), m, r.PathValue("issue"))
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusOK, map[string]any{"attachments": out})
}

// attach takes the raw file as the body, named by ?filename=. Agents and
// browsers both send that more easily than multipart.
func (h handlers) attach(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	ct := r.Header.Get("Content-Type")
	if mt, _, err := mime.ParseMediaType(ct); err == nil {
		ct = mt
	} else {
		ct = ""
	}
	r.Body = http.MaxBytesReader(w, r.Body, MaxAttachment+1)
	out, err := h.svc.Attach(r.Context(), m, r.PathValue("issue"), r.URL.Query().Get("filename"), ct, r.Body)
	if err != nil {
		return err
	}
	return httpx.Write(w, http.StatusCreated, out)
}

func (h handlers) download(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	a, f, err := h.svc.OpenAttachment(r.Context(), m, id)
	if err != nil {
		return err
	}
	defer f.Close()
	// Always a download, never rendered: uploads are untrusted.
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": a.Filename}))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Length", strconv.FormatInt(a.Size, 10))
	_, _ = io.Copy(w, f) // headers are sent; a failed copy just truncates
	return nil
}

func (h handlers) deleteAttachment(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	if err := h.svc.DeleteAttachment(r.Context(), m, id); err != nil {
		return err
	}
	return httpx.NoContent(w)
}

// crud wires create, update and delete handlers for a config kind; delete
// takes the space as ?space=.
func crud[In any](create func(context.Context, identity.Member, In) (uuid.UUID, error),
	update func(context.Context, identity.Member, uuid.UUID, In) error,
	remove func(context.Context, identity.Member, string, uuid.UUID) error) [3]identity.MemberHandler {
	var c, u, d identity.MemberHandler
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
	return [3]identity.MemberHandler{c, u, d}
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
		Items []LayoutItem `json:"items"`
	}
	if err := httpx.Read(w, r, &in); err != nil {
		return err
	}
	if in.Items == nil {
		in.Items = []LayoutItem{}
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
