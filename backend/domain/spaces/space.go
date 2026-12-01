// Package spaces holds spaces, their access levels and members.
//
// Access follows Jira. Open spaces let every organization member (not guests)
// view and edit; limited spaces let them view and comment; private spaces show
// outsiders only the name, key and lead. Members are users or groups holding a
// role; org owners and admins see everything.
//
// Like Linear, there are no permission schemes: the roles are fixed and what
// each may do is set here (see Roles and LevelFor).
package spaces

import (
	"time"

	"github.com/google/uuid"

	identity "app/domain/identity"
)

type Person struct {
	ID          uuid.UUID `json:"id"`
	DisplayName string    `json:"display_name"`
}

// PersonOf is the person an optional id and name point at, or nil.
func PersonOf(id *uuid.UUID, name *string) *Person {
	if id == nil {
		return nil
	}
	p := &Person{ID: *id}
	if name != nil {
		p.DisplayName = *name
	}
	return p
}

// Record is a space as stored, with what bears on one caller's access to it.
type Record struct {
	ID          uuid.UUID
	Key         string
	Name        string
	Description *string
	Type        string
	Access      string
	ArchivedAt  *time.Time
	CreatedAt   time.Time
	Documents   bool
	LeadUserID  *uuid.UUID
	LeadName    *string
	Visible     bool  // false hides the space beyond its name, key and lead
	RoleLevel   int32 // the highest level the caller's roles grant
}

// Space is what the caller may see. Outsiders of a private space get only
// key, name, lead and permission.
type Space struct {
	ID          *uuid.UUID `json:"id,omitempty"`
	Key         string     `json:"key"`
	Name        string     `json:"name"`
	Description *string    `json:"description,omitempty"`
	Type        string     `json:"type,omitempty"`
	Access      string     `json:"access,omitempty"`
	Lead        *Person    `json:"lead"`
	ArchivedAt  *time.Time `json:"archived_at,omitempty"`
	CreatedAt   *time.Time `json:"created_at,omitempty"`
	Documents   bool       `json:"documents_tab,omitempty"`
	Permission  Level      `json:"permission"`
	Member      bool       `json:"member"` // the caller belongs to the space
}

// View is the space as m, who holds level l, sees it.
func (r Record) View(m identity.Member, l Level) Space {
	s := Space{Key: r.Key, Name: r.Name, Permission: l, Member: r.IsMember(m)}
	if r.LeadUserID != nil {
		s.Lead = PersonOf(r.LeadUserID, r.LeadName)
	}
	if l == None {
		return s
	}
	s.ID, s.Description, s.Type, s.Access = &r.ID, r.Description, r.Type, r.Access
	s.ArchivedAt, s.CreatedAt, s.Documents = r.ArchivedAt, &r.CreatedAt, r.Documents
	return s
}

// Member is a user or a group holding a role in a space.
type Member struct {
	ID     uuid.UUID `json:"id"`
	Role   string    `json:"role"`
	User   *Person   `json:"user,omitempty"`
	Group  *Group    `json:"group,omitempty"`
	IsLead bool      `json:"is_space_lead,omitempty"`
}

// Group is an organization-wide set of users.
type Group struct {
	ID      uuid.UUID `json:"id"`
	Name    string    `json:"name"`
	Members *int64    `json:"members,omitempty"`
}
