package issues

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	identityhttp "app/interfaces/http/identity"
	"app/shared/live"
)

// SpaceLister is what the stream needs of the spaces context: the spaces the
// member can see, to pass on only their changes.
type SpaceLister interface {
	List(ctx context.Context, m identity.Member, archived bool) ([]spaces.Space, error)
}

// LiveRoutes serves the stream of changes to issues as server-sent events.
func LiveRoutes(mux *http.ServeMux, guard *identityhttp.Guard, hub *live.Hub, sp SpaceLister) {
	s := stream{hub, sp}
	mux.Handle("GET /v1/orgs/{org}/live", guard.Scoped("issues:read", s.serve))
}

type stream struct {
	hub    *live.Hub
	spaces SpaceLister
}

const (
	keepAlive    = 25 * time.Second
	recheckAfter = 30 * time.Second
)

// serve sends `event: change` with a live.Change for each change in a space
// the member can see, and a comment now and then so proxies keep it open.
func (s stream) serve(w http.ResponseWriter, r *http.Request, m identity.Member) error {
	ctx := r.Context()
	visible, err := s.visible(ctx, m)
	if err != nil {
		return err
	}
	checked := time.Now()
	changes, cancel := s.hub.Subscribe(m.OrgID)
	defer cancel()

	rc := http.NewResponseController(w)
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-cache")
	h.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	if _, err := fmt.Fprint(w, "retry: 3000\n: connected\n\n"); err != nil {
		return nil
	}
	_ = rc.Flush()

	tick := time.NewTicker(keepAlive)
	defer tick.Stop()
	for {
		var out string
		select {
		case <-ctx.Done():
			return nil
		case <-tick.C:
			out = ": ping\n\n"
		case c := <-changes:
			// Access may have changed since: look again, but not on every change.
			if !visible[c.Space] && time.Since(checked) > recheckAfter {
				if v, err := s.visible(ctx, m); err == nil {
					visible, checked = v, time.Now()
				}
			}
			if !visible[c.Space] {
				continue
			}
			data, _ := json.Marshal(c)
			out = "event: change\ndata: " + string(data) + "\n\n"
		}
		if _, err := fmt.Fprint(w, out); err != nil {
			return nil
		}
		if err := rc.Flush(); err != nil {
			return nil
		}
	}
}

func (s stream) visible(ctx context.Context, m identity.Member) (map[uuid.UUID]bool, error) {
	list, err := s.spaces.List(ctx, m, true)
	if err != nil {
		return nil, err
	}
	out := map[uuid.UUID]bool{}
	for _, sp := range list {
		if sp.ID != nil && sp.Permission >= spaces.View {
			out[*sp.ID] = true
		}
	}
	return out, nil
}
