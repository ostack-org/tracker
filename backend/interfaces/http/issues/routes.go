// Package issues serves the endpoints of work items and their configuration.
package issues

import (
	"net/http"

	"github.com/google/uuid"

	application "app/application/issues"
	identityhttp "app/interfaces/http/identity"
	"app/shared/apperr"
)

// Routes registers the issue and issue-configuration endpoints.
func Routes(mux *http.ServeMux, guard *identityhttp.Guard, svc *application.Service) {
	h, scoped := handlers{svc}, guard.Scoped
	const org = "/v1/orgs/{org}"
	mux.Handle("GET "+org+"/issue-config", scoped("issues:read", h.issueConfig))
	mux.Handle("POST "+org+"/issue-types", scoped("spaces:write", h.createIssueType))
	mux.Handle("PATCH "+org+"/issue-types/{id}", scoped("spaces:write", h.updateIssueType))
	mux.Handle("DELETE "+org+"/issue-types/{id}", scoped("spaces:write", h.deleteIssueType))
	mux.Handle("POST "+org+"/priorities", scoped("spaces:write", h.createPriority))
	mux.Handle("PATCH "+org+"/priorities/{id}", scoped("spaces:write", h.updatePriority))
	mux.Handle("DELETE "+org+"/priorities/{id}", scoped("spaces:write", h.deletePriority))
	for path, crud := range map[string][3]identityhttp.MemberHandler{
		"/statuses": crud(svc.CreateStatus, svc.UpdateStatus, svc.DeleteStatus),
		"/fields":   crud(svc.CreateField, svc.UpdateField, svc.DeleteField),
	} {
		mux.Handle("POST "+org+path, scoped("spaces:write", crud[0]))
		mux.Handle("PATCH "+org+path+"/{id}", scoped("spaces:write", crud[1]))
		mux.Handle("DELETE "+org+path+"/{id}", scoped("spaces:write", crud[2]))
	}
	wf := crud(svc.CreateWorkflow, svc.SaveWorkflow, svc.DeleteWorkflow)
	mux.Handle("GET "+org+"/workflows", scoped("issues:read", h.workflows))
	mux.Handle("POST "+org+"/workflows", scoped("spaces:write", wf[0]))
	mux.Handle("PUT "+org+"/workflows/{id}", scoped("spaces:write", wf[1]))
	mux.Handle("DELETE "+org+"/workflows/{id}", scoped("spaces:write", wf[2]))
	mux.Handle("POST "+org+"/workflows/{id}/default", scoped("spaces:write", h.setDefaultWorkflow))
	mux.Handle("PUT "+org+"/spaces/{key}/workflow-scheme", scoped("spaces:write", h.setWorkflowScheme))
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

	mux.Handle("GET "+issue+"/watchers", scoped("issues:read", h.watchers))
	mux.Handle("PUT "+issue+"/watchers", scoped("issues:write", h.watch(true)))
	mux.Handle("DELETE "+issue+"/watchers", scoped("issues:write", h.watch(false)))

	mux.Handle("GET "+issue+"/attachments", scoped("issues:read", h.attachments))
	mux.Handle("POST "+issue+"/attachments", scoped("issues:write", h.attach))
	mux.Handle("GET "+org+"/attachments/{id}", scoped("issues:read", h.download))
	mux.Handle("DELETE "+org+"/attachments/{id}", scoped("issues:write", h.deleteAttachment))
}

type handlers struct{ svc *application.Service }

func pathID(r *http.Request) (uuid.UUID, error) {
	id, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return id, apperr.ErrNotFound
	}
	return id, nil
}
