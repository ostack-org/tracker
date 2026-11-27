package issues

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"app/identity"
	"app/platform/apperr"
	"app/platform/blob"
	"app/platform/db/store"
	"app/spaces"
)

// MaxAttachment is the largest file an issue accepts.
const MaxAttachment = 25 << 20

// --- links ---

type Link struct {
	ID             uuid.UUID `json:"id"`
	Type           string    `json:"type"`
	Phrase         string    `json:"phrase"` // read as "<this issue> <phrase> <key>"
	Key            string    `json:"key"`
	Title          string    `json:"title"`
	Status         string    `json:"status"`
	StatusCategory string    `json:"status_category"`
}

type RemoteLink struct {
	ID           uuid.UUID `json:"id"`
	GlobalID     *string   `json:"global_id,omitempty"`
	Title        string    `json:"title"`
	URL          string    `json:"url"`
	Relationship *string   `json:"relationship,omitempty"`
}

type Links struct {
	Links  []Link       `json:"links"`
	Remote []RemoteLink `json:"remote_links"`
}

type LinkType struct {
	ID      uuid.UUID `json:"id"`
	Name    string    `json:"name"`
	Outward string    `json:"outward"`
	Inward  string    `json:"inward"`
}

func (s *Service) LinkTypes(ctx context.Context, m identity.Member) ([]LinkType, error) {
	out := []LinkType{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		rows, err := q.ListLinkTypes(ctx)
		for _, r := range rows {
			out = append(out, LinkType(r))
		}
		return err
	})
	return out, err
}

func (s *Service) Links(ctx context.Context, m identity.Member, key string) (Links, error) {
	out := Links{Links: []Link{}, Remote: []RemoteLink{}}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		out, err = links(ctx, q, r.ID)
		return err
	})
	return out, err
}

func links(ctx context.Context, q *store.Queries, id uuid.UUID) (Links, error) {
	out := Links{Links: []Link{}, Remote: []RemoteLink{}}
	rows, err := q.ListLinks(ctx, id)
	if err != nil {
		return out, err
	}
	for _, l := range rows {
		out.Links = append(out.Links, Link{l.ID, l.TypeName, l.Phrase, l.Key, l.Title, l.StatusName, l.StatusCategory})
	}
	remote, err := q.ListRemoteLinks(ctx, id)
	for _, l := range remote {
		out.Remote = append(out.Remote, RemoteLink{l.ID, l.GlobalID, l.Title, l.Url, l.Relationship})
	}
	return out, err
}

type LinkInput struct {
	Type  string `json:"type"`  // name, or a phrase such as "blocks" or "is blocked by"
	Issue string `json:"issue"` // the other issue's key
}

// Link joins two issues. An inward phrase ("is blocked by") points the link
// at this issue.
func (s *Service) Link(ctx context.Context, m identity.Member, key string, in LinkInput) (Links, error) {
	var out Links
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		other, _, err := open(ctx, q, m, in.Issue, spaces.View, false)
		if errors.Is(err, pgx.ErrNoRows) || errors.Is(err, apperr.ErrNotFound) || errors.Is(err, apperr.ErrForbidden) {
			return apperr.InvalidError("issue " + strconv.Quote(in.Issue) + " not found")
		}
		if err != nil {
			return err
		}
		if other.ID == r.ID {
			return apperr.InvalidError("an issue cannot link to itself")
		}
		t, err := q.ResolveLinkType(ctx, strings.TrimSpace(in.Type))
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.InvalidError("unknown link type " + strconv.Quote(in.Type))
		}
		if err != nil {
			return err
		}
		src, dst := r.ID, other.ID
		if strings.EqualFold(in.Type, t.Inward) && !strings.EqualFold(in.Type, t.Outward) {
			src, dst = dst, src
		}
		if _, err := q.CreateLink(ctx, store.CreateLinkParams{SourceIssueID: src, DestinationIssueID: dst, LinkTypeID: t.ID}); err != nil {
			return err
		}
		if err := event(ctx, q, a.ID, r.ID, "issue.linked", map[string]any{"key": r.Key, "type": t.Name, "issue": other.Key}); err != nil {
			return err
		}
		out, err = links(ctx, q, r.ID)
		return err
	})
	return out, err
}

func (s *Service) Unlink(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		l, err := q.GetLink(ctx, id)
		if err != nil {
			return err
		}
		if l.SourceIssueID != r.ID && l.DestinationIssueID != r.ID {
			return apperr.ErrNotFound
		}
		if _, err := q.DeleteLink(ctx, id); err != nil {
			return err
		}
		return event(ctx, q, a.ID, r.ID, "issue.unlinked", map[string]any{"key": r.Key, "link": id})
	})
}

type RemoteLinkInput struct {
	GlobalID     *string `json:"global_id"` // re-posting the same id updates the link
	Title        string  `json:"title"`
	URL          string  `json:"url"`
	Relationship *string `json:"relationship"`
}

func (s *Service) AddRemoteLink(ctx context.Context, m identity.Member, key string, in RemoteLinkInput) (Links, error) {
	in.Title = strings.TrimSpace(in.Title)
	if u, err := url.Parse(in.URL); err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return Links{}, apperr.InvalidError("url must be an absolute http(s) URL")
	}
	if in.Title == "" {
		in.Title = in.URL
	}
	var out Links
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		if _, err := q.CreateRemoteLink(ctx, store.CreateRemoteLinkParams{IssueID: r.ID, GlobalID: in.GlobalID,
			Title: in.Title, Url: in.URL, Relationship: in.Relationship}); err != nil {
			return err
		}
		if err := event(ctx, q, a.ID, r.ID, "issue.remote_linked", map[string]any{"key": r.Key, "url": in.URL}); err != nil {
			return err
		}
		out, err = links(ctx, q, r.ID)
		return err
	})
	return out, err
}

func (s *Service) DeleteRemoteLink(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		n, err := q.DeleteRemoteLink(ctx, store.DeleteRemoteLinkParams{ID: id, IssueID: r.ID})
		if err == nil && n == 0 {
			err = apperr.ErrNotFound
		}
		return err
	})
}

// --- comments ---

type Visibility struct {
	Type  string `json:"type"`  // "role" or "group"
	Value string `json:"value"` // the role or group name
}

type Comment struct {
	ID         uuid.UUID      `json:"id"`
	ParentID   *uuid.UUID     `json:"parent_id,omitempty"`
	Author     *spaces.Person `json:"author"`
	Body       string         `json:"body"`
	Visibility *Visibility    `json:"visibility,omitempty"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
}

// Comments lists the comments the caller may see, oldest first.
func (s *Service) Comments(ctx context.Context, m identity.Member, key string, limit, offset int32) ([]Comment, error) {
	out := []Comment{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		rows, err := q.ListComments(ctx, store.ListCommentsParams{IssueID: r.ID, Lim: limit, Off: offset})
		for _, c := range rows {
			v := &Visibility{}
			switch {
			case c.RoleName != nil:
				v.Type, v.Value = "role", *c.RoleName
			case c.GroupName != nil:
				v.Type, v.Value = "group", *c.GroupName
			default:
				v = nil
			}
			out = append(out, Comment{c.ID, c.ParentID, person(c.AuthorID, c.AuthorName), c.BodyMd, v, c.CreatedAt, c.UpdatedAt})
		}
		return err
	})
	return out, err
}

type CommentInput struct {
	Body       string      `json:"body"` // markdown
	ParentID   *uuid.UUID  `json:"parent_id"`
	Visibility *Visibility `json:"visibility"`
}

func checkBody(b string) (string, error) {
	b = strings.TrimSpace(b)
	if b == "" || len(b) > 32<<10 {
		return "", apperr.InvalidError("body must be 1-32768 bytes")
	}
	return b, nil
}

// AddComment needs only View access: viewers may comment, as in Jira. The
// author starts watching the issue.
func (s *Service) AddComment(ctx context.Context, m identity.Member, key string, in CommentInput) (Comment, error) {
	body, err := checkBody(in.Body)
	if err != nil {
		return Comment{}, err
	}
	var out Comment
	err = s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.View, true)
		if err != nil {
			return err
		}
		p := store.CreateCommentParams{IssueID: r.ID, ParentID: in.ParentID, BodyMd: body}
		if in.ParentID != nil {
			c, err := q.GetComment(ctx, *in.ParentID)
			if err != nil || c.IssueID != r.ID {
				return apperr.InvalidError("parent comment not found on this issue")
			}
		}
		if v := in.Visibility; v != nil {
			switch v.Type {
			case "role":
				id, err := q.GetRoleByName(ctx, store.GetRoleByNameParams{Name: v.Value, SpaceID: &a.ID})
				if err != nil {
					return apperr.InvalidError("unknown role " + strconv.Quote(v.Value))
				}
				p.VisibleToRoleID = &id
			case "group":
				id, err := q.ResolveGroup(ctx, v.Value)
				if err != nil {
					return apperr.InvalidError("unknown group " + strconv.Quote(v.Value))
				}
				p.VisibleToGroupID = &id
			default:
				return apperr.InvalidError(`visibility type must be "role" or "group"`)
			}
			ok, err := q.CanRestrictComment(ctx, store.CanRestrictCommentParams{RoleID: p.VisibleToRoleID, GroupID: p.VisibleToGroupID, IssueID: r.ID})
			if err != nil {
				return err
			}
			if !ok {
				return apperr.InvalidError("you can only restrict a comment to a role you hold or a group you belong to")
			}
		}
		id, err := q.CreateComment(ctx, p)
		if err != nil {
			return err
		}
		if err := q.AddWatch(ctx, store.AddWatchParams{IssueID: r.ID, UserID: m.UserID}); err != nil {
			return err
		}
		if err := event(ctx, q, a.ID, r.ID, "comment.created", map[string]any{"key": r.Key, "comment": id}); err != nil {
			return err
		}
		out = Comment{ID: id, ParentID: in.ParentID, Author: &spaces.Person{ID: m.UserID}, Body: body, Visibility: in.Visibility,
			CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC()}
		return nil
	})
	return out, err
}

// editComment loads a comment the caller may change: their own, or any as a
// space administrator.
func editComment(ctx context.Context, q *store.Queries, m identity.Member, key string, id uuid.UUID) (store.GetIssueRow, spaces.Access, error) {
	r, a, err := open(ctx, q, m, key, spaces.View, true)
	if err != nil {
		return r, a, err
	}
	c, err := q.GetComment(ctx, id)
	if err != nil {
		return r, a, err
	}
	if c.IssueID != r.ID {
		return r, a, apperr.ErrNotFound
	}
	if (c.AuthorID == nil || *c.AuthorID != m.UserID) && a.Level < spaces.Admin {
		return r, a, apperr.ErrForbidden
	}
	return r, a, nil
}

func (s *Service) UpdateComment(ctx context.Context, m identity.Member, key string, id uuid.UUID, body string) error {
	body, err := checkBody(body)
	if err != nil {
		return err
	}
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := editComment(ctx, q, m, key, id)
		if err != nil {
			return err
		}
		if _, err := q.UpdateComment(ctx, store.UpdateCommentParams{ID: id, BodyMd: body}); err != nil {
			return err
		}
		return event(ctx, q, a.ID, r.ID, "comment.updated", map[string]any{"key": r.Key, "comment": id})
	})
}

func (s *Service) DeleteComment(ctx context.Context, m identity.Member, key string, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := editComment(ctx, q, m, key, id)
		if err != nil {
			return err
		}
		if _, err := q.DeleteComment(ctx, id); err != nil {
			return err
		}
		return event(ctx, q, a.ID, r.ID, "comment.deleted", map[string]any{"key": r.Key, "comment": id})
	})
}

// --- votes and watches ---

type Social struct {
	Votes    int64 `json:"votes"`
	Voted    bool  `json:"voted"`
	Watchers int64 `json:"watchers"`
	Watching bool  `json:"watching"`
}

// Vote adds or removes the caller's vote. As in Jira, reporters cannot vote
// for their own issues, nor can anyone vote on resolved ones.
func (s *Service) Vote(ctx context.Context, m identity.Member, key string, on bool) (Social, error) {
	var out Social
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, true)
		if err != nil {
			return err
		}
		if on {
			if r.ReporterID != nil && *r.ReporterID == m.UserID {
				return apperr.InvalidError("you cannot vote for an issue you reported")
			}
			if r.ResolutionID != nil {
				return apperr.InvalidError("you cannot vote on a resolved issue")
			}
			err = q.AddVote(ctx, r.ID)
		} else {
			err = q.RemoveVote(ctx, r.ID)
		}
		if err != nil {
			return err
		}
		row, err := q.IssueSocial(ctx, r.ID)
		out = Social(row)
		return err
	})
	return out, err
}

// Watch starts or stops a user watching. Others may be added or removed only
// by space administrators, and must be able to see the space.
func (s *Service) Watch(ctx context.Context, m identity.Member, key string, user *uuid.UUID, on bool) (Social, error) {
	var out Social
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.View, true)
		if err != nil {
			return err
		}
		who := m.UserID
		if user != nil && *user != m.UserID {
			if a.Level < spaces.Admin {
				return apperr.ErrForbidden
			}
			if on {
				if err := checkCanSee(ctx, q, a.ID, user); err != nil {
					return err
				}
			}
			who = *user
		}
		if on {
			err = q.AddWatch(ctx, store.AddWatchParams{IssueID: r.ID, UserID: who})
		} else {
			err = q.RemoveWatch(ctx, store.RemoveWatchParams{IssueID: r.ID, UserID: who})
		}
		if err != nil {
			return err
		}
		row, err := q.IssueSocial(ctx, r.ID)
		out = Social(row)
		return err
	})
	return out, err
}

func (s *Service) Watchers(ctx context.Context, m identity.Member, key string) ([]spaces.Person, error) {
	out := []spaces.Person{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		rows, err := q.ListWatchers(ctx, r.ID)
		for _, u := range rows {
			out = append(out, spaces.Person{ID: u.ID, DisplayName: u.DisplayName})
		}
		return err
	})
	return out, err
}

// --- attachments ---

type Attachment struct {
	ID        uuid.UUID      `json:"id"`
	Filename  string         `json:"filename"`
	MimeType  *string        `json:"mime_type"`
	Size      int64          `json:"size"`
	Author    *spaces.Person `json:"author"`
	CreatedAt time.Time      `json:"created_at"`
}

func (s *Service) Attachments(ctx context.Context, m identity.Member, key string) ([]Attachment, error) {
	out := []Attachment{}
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, _, err := open(ctx, q, m, key, spaces.View, false)
		if err != nil {
			return err
		}
		rows, err := q.ListAttachments(ctx, r.ID)
		for _, a := range rows {
			out = append(out, Attachment{a.ID, a.Filename, a.MimeType, a.SizeBytes, person(a.AuthorID, a.AuthorName), a.CreatedAt})
		}
		return err
	})
	return out, err
}

func cleanFilename(name string) (string, error) {
	name = strings.TrimSpace(name)
	if i := strings.LastIndexAny(name, `/\`); i >= 0 {
		name = name[i+1:]
	}
	if name == "" || name == "." || name == ".." || len(name) > 255 || strings.ContainsFunc(name, func(r rune) bool { return r < 0x20 || r == 0x7f }) {
		return "", apperr.InvalidError("filename must be 1-255 characters")
	}
	return name, nil
}

// Attach stores a file on an issue. The space is checked before the upload is
// read, so outsiders cannot fill the disk.
func (s *Service) Attach(ctx context.Context, m identity.Member, key, filename, mime string, body io.Reader) (Attachment, error) {
	if s.files == "" {
		return Attachment{}, apperr.ConflictError("attachments are not configured on this server")
	}
	name, err := cleanFilename(filename)
	if err != nil {
		return Attachment{}, err
	}
	err = s.tx(ctx, m, func(q *store.Queries) error {
		_, _, err := open(ctx, q, m, key, spaces.Edit, true)
		return err
	})
	if err != nil {
		return Attachment{}, err
	}
	path, size, sum, err := s.files.Put(body, MaxAttachment)
	if errors.Is(err, blob.ErrTooLarge) {
		return Attachment{}, apperr.InvalidError(fmt.Sprintf("files are limited to %d MiB", MaxAttachment>>20))
	}
	if err != nil {
		return Attachment{}, err
	}
	var out Attachment
	err = s.tx(ctx, m, func(q *store.Queries) error {
		r, a, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		row, err := q.CreateAttachment(ctx, store.CreateAttachmentParams{IssueID: r.ID, Filename: name, MimeType: blank(mime),
			StoragePath: &path, SizeBytes: size, Sha256: sum})
		if err != nil {
			return err
		}
		out = Attachment{row.ID, name, blank(mime), size, &spaces.Person{ID: m.UserID}, row.CreatedAt}
		return event(ctx, q, a.ID, r.ID, "attachment.created", map[string]any{"key": r.Key, "attachment": row.ID, "filename": name})
	})
	return out, err
}

// OpenAttachment returns the file's metadata and contents. The caller closes it.
func (s *Service) OpenAttachment(ctx context.Context, m identity.Member, id uuid.UUID) (Attachment, io.ReadCloser, error) {
	var out Attachment
	var path *string
	err := s.tx(ctx, m, func(q *store.Queries) error {
		a, err := q.GetAttachment(ctx, id)
		if err != nil {
			return err
		}
		out, path = Attachment{ID: a.ID, Filename: a.Filename, MimeType: a.MimeType, Size: a.SizeBytes}, a.StoragePath
		return nil
	})
	if err != nil {
		return out, nil, err
	}
	if path == nil || s.files == "" {
		return out, nil, apperr.ErrNotFound
	}
	f, err := s.files.Open(*path)
	if err != nil {
		return out, nil, apperr.ErrNotFound
	}
	return out, f, nil
}

// DeleteAttachment removes the record. The blob stays, since other
// attachments may share it.
func (s *Service) DeleteAttachment(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(q *store.Queries) error {
		at, err := q.GetAttachment(ctx, id)
		if err != nil {
			return err
		}
		r, err := q.GetIssue(ctx, at.IssueID)
		if err != nil {
			return err
		}
		a, err := spaces.Check(ctx, q, m, r.SpaceKey, spaces.Edit, true)
		if err != nil {
			return err
		}
		if (at.AuthorID == nil || *at.AuthorID != m.UserID) && a.Level < spaces.Admin {
			return apperr.ErrForbidden
		}
		if _, err := q.DeleteAttachment(ctx, id); err != nil {
			return err
		}
		return event(ctx, q, a.ID, r.ID, "attachment.deleted", map[string]any{"key": r.Key, "attachment": id})
	})
}

// --- moving ---

type MoveInput struct {
	Version *int32  `json:"version"`
	Space   string  `json:"space"`  // target space key
	Status  *string `json:"status"` // needed when the current status is not in the target workflow
}

// Move gives an issue, and its sub-tasks, a new key in another space. The old
// keys keep resolving. Sub-tasks move only with their parent.
func (s *Service) Move(ctx context.Context, m identity.Member, key string, in MoveInput) (Issue, error) {
	var out Issue
	err := s.tx(ctx, m, func(q *store.Queries) error {
		r, from, err := open(ctx, q, m, key, spaces.Edit, true)
		if err != nil {
			return err
		}
		if in.Version != nil && *in.Version != r.Version {
			return ErrStale
		}
		if r.HierarchyLevel < 0 {
			return apperr.InvalidError("sub-tasks move with their parent; move " + fmt.Sprintf("%s-%d", deref(r.ParentSpaceKey), deref64(r.ParentNumber)))
		}
		to, err := spaces.Check(ctx, q, m, in.Space, spaces.Edit, true)
		if err != nil {
			return err
		}
		if to.ID == from.ID {
			return apperr.InvalidError("the issue is already in " + to.Key)
		}
		kids, err := q.ListSubtaskIDs(ctx, &r.ID)
		if err != nil {
			return err
		}
		if err := moveOne(ctx, q, r, from, to, in.Status, r.ParentID); err != nil {
			return err
		}
		for _, k := range kids {
			kr, err := q.GetIssue(ctx, k)
			if err != nil {
				return err
			}
			if err := moveOne(ctx, q, kr, from, to, nil, &r.ID); err != nil {
				return err
			}
		}
		out, err = view(ctx, q, r.ID, to.Level)
		return err
	})
	return out, err
}

func moveOne(ctx context.Context, q *store.Queries, r store.GetIssueRow, from, to spaces.Access, status *string, parent *uuid.UUID) error {
	if _, err := q.ResolveIssueType(ctx, store.ResolveIssueTypeParams{Ref: r.TypeID.String(), SpaceID: to.ID}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.InvalidError(to.Key + " does not offer issue type " + strconv.Quote(r.TypeName))
		}
		return err
	}
	wf, err := q.IssueWorkflow(ctx, store.IssueWorkflowParams{SpaceID: to.ID, TypeID: r.TypeID})
	if err != nil {
		return err
	}
	st, stName := r.StatusID, r.StatusName
	ok, err := q.StatusInWorkflow(ctx, store.StatusInWorkflowParams{WorkflowID: wf, StatusID: st})
	if err != nil {
		return err
	}
	if status != nil {
		ts, err := q.ListTransitions(ctx, store.ListTransitionsParams{WorkflowID: wf, StatusID: st, SpaceID: to.ID})
		if err != nil {
			return err
		}
		ok = false
		for _, t := range ts {
			if strings.EqualFold(t.ToStatusName, *status) || t.ToStatusID.String() == *status {
				st, stName, ok = t.ToStatusID, t.ToStatusName, true
				break
			}
		}
		if !ok {
			return apperr.InvalidError("status " + strconv.Quote(*status) + " is not in " + to.Key + "'s workflow")
		}
	}
	if !ok {
		if st, err = q.InitialStatus(ctx, wf); err != nil {
			return apperr.InvalidError(r.Key + "'s status " + strconv.Quote(r.StatusName) + " is not in " + to.Key + "'s workflow; pass status")
		}
		stName = ""
	}
	num, err := q.AllocateIssueNumber(ctx, to.ID)
	if err != nil {
		return err
	}
	if err := q.MoveIssue(ctx, store.MoveIssueParams{ID: r.ID, SpaceID: to.ID, IssueNumber: num.IssueNumber, StatusID: st, ParentID: parent}); err != nil {
		return err
	}
	if err := q.AddIssueAlias(ctx, store.AddIssueAliasParams{Key: r.Key, IssueID: r.ID}); err != nil {
		return err
	}
	if stName == "" {
		moved, err := q.GetIssue(ctx, r.ID)
		if err != nil {
			return err
		}
		stName = moved.StatusName
	}
	newKey := fmt.Sprintf("%s-%d", num.Key, num.IssueNumber)
	changes := []change{
		{"space", from.ID.String(), from.Key, to.ID.String(), to.Key},
		{"key", "", r.Key, "", newKey},
	}
	if st != r.StatusID {
		changes = append(changes, change{"status", r.StatusID.String(), r.StatusName, st.String(), stName})
	}
	r.Key = newKey
	return record(ctx, q, to.ID, r, "issue.moved", changes)
}

func deref64(n *int64) int64 {
	if n == nil {
		return 0
	}
	return *n
}
