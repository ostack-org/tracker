package issues

import (
	"strings"
	"time"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// MaxAttachment is the largest file an issue accepts.
const MaxAttachment = 25 << 20

type Link struct {
	ID             uuid.UUID `json:"id"`
	Type           string    `json:"type"`
	Phrase         string    `json:"phrase"` // read as "<this issue> <phrase> <key>"
	Key            string    `json:"key"`
	Title          string    `json:"title"`
	Status         string    `json:"status"`
	StatusCategory string    `json:"status_category"`
	StatusColor    *string   `json:"status_color,omitempty"`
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

// Inverted reports whether the phrase reads the link backwards, pointing it at
// the issue the phrase is said about.
func (t LinkType) Inverted(phrase string) bool {
	return strings.EqualFold(phrase, t.Inward) && !strings.EqualFold(phrase, t.Outward)
}

type LinkInput struct {
	Type  string `json:"type"`  // name, or a phrase such as "blocks" or "is blocked by"
	Issue string `json:"issue"` // the other issue's key
}

type RemoteLinkInput struct {
	GlobalID     *string `json:"global_id"` // re-posting the same id updates the link
	Title        string  `json:"title"`
	URL          string  `json:"url"`
	Relationship *string `json:"relationship"`
}

// Prepare checks the link and titles an untitled one by its address.
func (in RemoteLinkInput) Prepare() (RemoteLinkInput, error) {
	in.Title = strings.TrimSpace(in.Title)
	if !isWebURL(in.URL) {
		return in, apperr.InvalidError("url must be an absolute http(s) URL")
	}
	if in.Title == "" {
		in.Title = in.URL
	}
	return in, nil
}

type Visibility struct {
	Type  string `json:"type"`  // "role" or "group"
	Value string `json:"value"` // the role or group name
}

type Comment struct {
	ID         uuid.UUID      `json:"id"`
	ParentID   *uuid.UUID     `json:"parent_id,omitempty"`
	Author     *spaces.Person `json:"author"`
	Agent      string         `json:"agent,omitempty"` // the author's coding agent that wrote it
	Body       string         `json:"body"`
	Visibility *Visibility    `json:"visibility,omitempty"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
}

type CommentInput struct {
	Body       string      `json:"body"` // markdown
	ParentID   *uuid.UUID  `json:"parent_id"`
	Visibility *Visibility `json:"visibility"`
}

// NewComment is a comment to be stored.
type NewComment struct {
	IssueID          uuid.UUID
	ParentID         *uuid.UUID
	Body             string
	VisibleToRoleID  *uuid.UUID
	VisibleToGroupID *uuid.UUID
}

func CleanBody(b string) (string, error) {
	b = strings.TrimSpace(b)
	if b == "" || len(b) > 32<<10 {
		return "", apperr.InvalidError("body must be 1-32768 bytes")
	}
	return b, nil
}

// Authored says which issue something belongs to and who made it.
type Authored struct {
	IssueID  uuid.UUID
	AuthorID *uuid.UUID
}

// ChangeableBy reports whether a user may change it: their own, or anything as
// a space administrator.
func (a Authored) ChangeableBy(user uuid.UUID, level spaces.Level) bool {
	return (a.AuthorID != nil && *a.AuthorID == user) || level >= spaces.Admin
}

type Attachment struct {
	ID        uuid.UUID      `json:"id"`
	Filename  string         `json:"filename"`
	MimeType  *string        `json:"mime_type"`
	Size      int64          `json:"size"`
	Author    *spaces.Person `json:"author"`
	CreatedAt time.Time      `json:"created_at"`
}

// StoredAttachment is an attachment with where its file is.
type StoredAttachment struct {
	Attachment
	Authored
	Path *string
}

// NewAttachment is an attachment to be stored.
type NewAttachment struct {
	IssueID  uuid.UUID
	Filename string
	MimeType *string
	Path     string
	Size     int64
	SHA256   []byte
}

func CleanFilename(name string) (string, error) {
	name = strings.TrimSpace(name)
	if i := strings.LastIndexAny(name, `/\`); i >= 0 {
		name = name[i+1:]
	}
	if name == "" || name == "." || name == ".." || len(name) > 255 || strings.ContainsFunc(name, func(r rune) bool { return r < 0x20 || r == 0x7f }) {
		return "", apperr.InvalidError("filename must be 1-255 characters")
	}
	return name, nil
}
