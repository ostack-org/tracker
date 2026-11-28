// Package memory holds the team's memory: decisions, conventions, lessons and
// notes that people and their coding agents keep, so that a new session
// recalls them with their sources. Current issue state is never memory; it
// always comes from the issues context.
package memory

import (
	"crypto/sha256"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	identity "app/domain/identity"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

// Scope says who a memory is for: everyone in the organization, a space, one
// issue, or only the person who kept it.
type Scope string

const (
	OrgScope   Scope = "organization"
	SpaceScope Scope = "space"
	IssueScope Scope = "issue"
	UserScope  Scope = "user"
)

// Kind says what sort of thing is remembered.
type Kind string

var kinds = []Kind{"preference", "convention", "decision", "fact", "lesson", "handoff", "note"}

// Decays reports whether recall of this kind fades with age. Standing
// decisions, conventions and preferences stay true until superseded.
func (k Kind) Decays() bool { return k != "decision" && k != "convention" && k != "preference" }

// Tier says how a memory enters an agent's context: core memory starts every
// session; archival memory only through search.
type Tier string

const (
	Core     Tier = "core"
	Archival Tier = "archival"
)

// Trust says where a memory came from: a person, a person's coding agent, or
// content nobody vouched for (imports, comments).
type Trust string

const (
	ByUser    Trust = "user"
	ByAgent   Trust = "agent"
	Untrusted Trust = "untrusted"
)

// State is a memory's place in its life. A candidate waits for a person's
// approval and a superseded memory is kept; neither is recalled.
type State string

const (
	Candidate  State = "candidate"
	Active     State = "active"
	Superseded State = "superseded"
)

// Limits on what one memory holds, so that recall stays small.
const (
	TitleLimit = 120  // characters
	BodyLimit  = 4000 // characters, about 1,000 tokens
)

// Memory is one remembered thing.
type Memory struct {
	ID         uuid.UUID      `json:"id"`
	Scope      Scope          `json:"scope"`
	Space      string         `json:"space,omitempty"` // key
	Issue      string         `json:"issue,omitempty"` // key
	Tier       Tier           `json:"tier"`
	Kind       Kind           `json:"kind"`
	Title      string         `json:"title"`
	Body       string         `json:"body"`
	Tokens     int            `json:"tokens"`
	Importance float32        `json:"importance"`
	Trust      Trust          `json:"trust"`
	State      State          `json:"state"`
	Supersedes *uuid.UUID     `json:"supersedes,omitempty"`
	Author     *spaces.Person `json:"author"`
	Agent      string         `json:"agent,omitempty"` // the coding agent that kept it for Author
	Sources    []Source       `json:"sources"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	CanEdit    bool           `json:"can_edit"`
	CanApprove bool           `json:"can_approve,omitempty"` // a candidate the reader may approve or reject

	SpaceID  *uuid.UUID `json:"-"`
	IssueID  *uuid.UUID `json:"-"`
	AuthorID *uuid.UUID `json:"-"`
}

// SourceType names what a memory was drawn from.
type SourceType string

const (
	IssueSource    SourceType = "issue"
	DocumentSource SourceType = "document"
	CommentSource  SourceType = "comment"
	RunSource      SourceType = "agent_run"
	ManualSource   SourceType = "manual" // written down by a person or agent, from no record
)

// Source is where a memory came from, cited when it is recalled.
type Source struct {
	Type  SourceType `json:"type"`
	Ref   string     `json:"ref,omitempty"`   // the issue's key, also for a comment or run on it
	ID    *uuid.UUID `json:"id,omitempty"`    // the issue, document, comment or run
	Space string     `json:"space,omitempty"` // a document's space key
	Title string     `json:"title,omitempty"` // a document's title
}

// Cite is a cited record other than an issue: a document, comment or run.
type Cite struct {
	Type SourceType
	ID   uuid.UUID
}

// recordRef reads a cited record: "doc:<id>" or a bare id for a document,
// "comment:<id>" and "run:<id>".
func recordRef(s string) (Cite, bool) {
	s = strings.ToLower(s)
	typ := DocumentSource
	if rest, ok := strings.CutPrefix(s, "comment:"); ok {
		typ, s = CommentSource, rest
	} else if rest, ok := strings.CutPrefix(s, "run:"); ok {
		typ, s = RunSource, rest
	} else {
		s = strings.TrimPrefix(s, "doc:")
	}
	id, err := uuid.Parse(s)
	return Cite{Type: typ, ID: id}, err == nil
}

// Tokens estimates how many model tokens a text takes: about four
// characters each.
func Tokens(s string) int { return (utf8.RuneCountInString(s) + 3) / 4 }

// Draft is a memory about to be kept, checked.
type Draft struct {
	Scope      Scope
	SpaceKey   string
	IssueKey   string
	Tier       Tier
	Kind       Kind
	Title      string
	Body       string
	Importance float32
	Trust      Trust
	State      State
	Supersedes *uuid.UUID
	Sources    []string // issue keys
	Records    []Cite   // cited documents, comments and runs
}

// Input is what a person or agent asks to remember.
type Input struct {
	Scope      string     `json:"scope"`
	Space      string     `json:"space"`
	Issue      string     `json:"issue"`
	Tier       string     `json:"tier"`
	Kind       string     `json:"kind"`
	Title      string     `json:"title"`
	Body       string     `json:"body"`
	Importance *float32   `json:"importance"`
	Supersedes *uuid.UUID `json:"supersedes"`
	// Issue keys, documents ("doc:<id>" or the bare id), comments
	// ("comment:<id>") and agent runs ("run:<id>").
	Sources []string `json:"sources"`
}

// NewDraft checks what m asks to remember. A coding agent's memory is
// trusted as the agent's and may not be core: only people decide what every
// session starts with, so text an agent read cannot promote itself.
func NewDraft(m identity.Member, in Input) (Draft, error) {
	d := Draft{
		Scope: Scope(strings.ToLower(strings.TrimSpace(in.Scope))), SpaceKey: strings.ToUpper(strings.TrimSpace(in.Space)),
		IssueKey: strings.ToUpper(strings.TrimSpace(in.Issue)), Tier: Archival, Kind: "note",
		Title: strings.TrimSpace(in.Title), Body: strings.TrimSpace(in.Body), Importance: 0.5,
		Trust: ByUser, State: Active, Supersedes: in.Supersedes,
	}
	if m.Agent != "" {
		d.Trust = ByAgent
	}
	if d.Scope == "" {
		switch {
		case d.IssueKey != "":
			d.Scope = IssueScope
		case d.SpaceKey != "":
			d.Scope = SpaceScope
		default:
			d.Scope = OrgScope
		}
	}
	switch d.Scope {
	case OrgScope:
		d.SpaceKey, d.IssueKey = "", ""
	case SpaceScope:
		if d.SpaceKey == "" {
			return Draft{}, apperr.InvalidError("a space memory needs a space")
		}
		d.IssueKey = ""
	case IssueScope:
		if d.IssueKey == "" {
			return Draft{}, apperr.InvalidError("an issue memory needs an issue")
		}
		d.SpaceKey = ""
	case UserScope:
		d.SpaceKey, d.IssueKey = "", ""
	default:
		return Draft{}, apperr.InvalidError("scope must be organization, space, issue or user")
	}
	if in.Tier != "" {
		t, err := ParseTier(in.Tier)
		if err != nil {
			return Draft{}, err
		}
		d.Tier = t
	}
	if d.Tier == Core {
		if d.Trust != ByUser {
			return Draft{}, apperr.InvalidError("only a person can add core memory; remember it as archival and ask them to promote it")
		}
		if d.Scope == IssueScope {
			return Draft{}, apperr.InvalidError("core memory is for the organization, a space or yourself, not one issue")
		}
	}
	if in.Kind != "" {
		k, err := ParseKind(in.Kind)
		if err != nil {
			return Draft{}, err
		}
		d.Kind = k
	}
	if in.Importance != nil {
		if *in.Importance < 0 || *in.Importance > 1 {
			return Draft{}, apperr.InvalidError("importance is between 0 and 1")
		}
		d.Importance = *in.Importance
	}
	if err := CheckText(d.Title, d.Body); err != nil {
		return Draft{}, err
	}
	seen := map[string]bool{}
	for _, s := range in.Sources {
		s = strings.TrimSpace(s)
		if c, ok := recordRef(s); ok {
			if !seen[c.ID.String()] {
				seen[c.ID.String()] = true
				d.Records = append(d.Records, c)
			}
			continue
		}
		s = strings.ToUpper(s)
		if s != "" && !seen[s] {
			seen[s] = true
			d.Sources = append(d.Sources, s)
		}
	}
	if len(d.Sources)+len(d.Records) > 10 {
		return Draft{}, apperr.InvalidError("cite at most 10 sources")
	}
	if d.IssueKey != "" && !seen[d.IssueKey] {
		d.Sources = append([]string{d.IssueKey}, d.Sources...)
	}
	return d, nil
}

// CheckText checks a memory's title and body: present, short enough and free
// of secrets.
func CheckText(title, body string) error {
	switch {
	case title == "" || body == "":
		return apperr.InvalidError("a memory needs a title and a body")
	case utf8.RuneCountInString(title) > TitleLimit:
		return apperr.InvalidError("title is longer than 120 characters")
	case utf8.RuneCountInString(body) > BodyLimit:
		return apperr.InvalidError("body is longer than 4000 characters; keep memory short and link the issue")
	}
	if err := CheckSecrets(title + "\n" + body); err != nil {
		return err
	}
	return CheckState(title + "\n" + body)
}

// NewProposal checks a memory drawn from content nobody vouched for, such as
// lessons an agent drew from what it read. It is untrusted and
// waits as a candidate, archival, until a person approves it; until then it
// is never recalled.
func NewProposal(m identity.Member, in Input) (Draft, error) {
	if in.Kind == "" {
		in.Kind = "lesson"
	}
	if t := strings.ToLower(strings.TrimSpace(in.Tier)); t != "" && t != string(Archival) {
		return Draft{}, apperr.InvalidError("a proposed memory is archival until a person approves it")
	}
	if in.Supersedes != nil {
		return Draft{}, apperr.InvalidError("a proposed memory cannot replace another; approve it, then supersede")
	}
	d, err := NewDraft(m, in)
	if err != nil {
		return Draft{}, err
	}
	d.Trust, d.State = Untrusted, Candidate
	return d, nil
}

func ParseTier(s string) (Tier, error) {
	t := Tier(strings.ToLower(strings.TrimSpace(s)))
	if t != Core && t != Archival {
		return "", apperr.InvalidError("tier must be core or archival")
	}
	return t, nil
}

func ParseKind(s string) (Kind, error) {
	k := Kind(strings.ToLower(strings.TrimSpace(s)))
	for _, v := range kinds {
		if v == k {
			return k, nil
		}
	}
	return "", apperr.InvalidError("kind must be preference, convention, decision, fact, lesson, handoff or note")
}

// Hash identifies a memory's content for deduplication: the same title and
// body, ignoring case and spacing, are the same memory.
func Hash(title, body string) []byte {
	norm := strings.ToLower(strings.Join(strings.Fields(title), " ") + "\n" + strings.Join(strings.Fields(body), " "))
	h := sha256.Sum256([]byte(norm))
	return h[:]
}

// Change is an edit to a memory. Nil fields stay.
type Change struct {
	Title      *string  `json:"title"`
	Body       *string  `json:"body"`
	Kind       *string  `json:"kind"`
	Tier       *string  `json:"tier"`
	Importance *float32 `json:"importance"`
}

// Apply edits mem as m asks. Promoting to core follows NewDraft's rule.
func (ch Change) Apply(m identity.Member, mem Memory) (Memory, error) {
	if ch.Title != nil {
		mem.Title = strings.TrimSpace(*ch.Title)
	}
	if ch.Body != nil {
		mem.Body = strings.TrimSpace(*ch.Body)
	}
	if err := CheckText(mem.Title, mem.Body); err != nil {
		return Memory{}, err
	}
	if ch.Kind != nil {
		k, err := ParseKind(*ch.Kind)
		if err != nil {
			return Memory{}, err
		}
		mem.Kind = k
	}
	if ch.Tier != nil {
		t, err := ParseTier(*ch.Tier)
		if err != nil {
			return Memory{}, err
		}
		if t == Core && mem.Tier != Core {
			if mem.State == Candidate {
				return Memory{}, apperr.InvalidError("approve this memory before promoting it to core")
			}
			if m.Agent != "" {
				return Memory{}, apperr.InvalidError("only a person can promote memory to core")
			}
			if mem.Scope == IssueScope {
				return Memory{}, apperr.InvalidError("core memory is for the organization, a space or yourself, not one issue")
			}
		}
		mem.Tier = t
	}
	if ch.Importance != nil {
		if *ch.Importance < 0 || *ch.Importance > 1 {
			return Memory{}, apperr.InvalidError("importance is between 0 and 1")
		}
		mem.Importance = *ch.Importance
	}
	mem.Tokens = Tokens(mem.Title) + Tokens(mem.Body)
	return mem, nil
}
