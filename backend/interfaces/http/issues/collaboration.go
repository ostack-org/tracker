package issues

import (
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	"app/interfaces/http/httpx"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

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
	var in domain.LinkInput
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
	var in domain.RemoteLinkInput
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
	var in domain.CommentInput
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

func (h handlers) vote(on bool) identityhttp.MemberHandler {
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
func (h handlers) watch(on bool) identityhttp.MemberHandler {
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
	r.Body = http.MaxBytesReader(w, r.Body, domain.MaxAttachment+1)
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
