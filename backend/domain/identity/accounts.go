package identity

import (
	"time"

	"github.com/google/uuid"
)

// User is a user's own profile.
type User struct {
	ID          uuid.UUID `json:"id"`
	Email       *string   `json:"email"`
	DisplayName string    `json:"display_name"`
}

// Organization is one the user belongs to, with their role in it.
type Organization struct {
	Subdomain string `json:"subdomain"`
	Name      string `json:"name"`
	Role      string `json:"role"`
	// Logo is the SHA-256 its logo is served under, or nil.
	Logo *string `json:"logo"`
}

// Account is a member of an organization, human or agent.
type Account struct {
	ID          uuid.UUID `json:"id"`
	Kind        string    `json:"kind"`
	Email       *string   `json:"email"`
	DisplayName string    `json:"display_name"`
	Role        string    `json:"role"`
	IsActive    bool      `json:"is_active"`
}

// APIToken is a token as listed; its secret is never stored.
type APIToken struct {
	ID         uuid.UUID  `json:"id"`
	UserID     uuid.UUID  `json:"user_id"`
	Name       string     `json:"name"`
	Scopes     []string   `json:"scopes"`
	ExpiresAt  *time.Time `json:"expires_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
}

// Tokens are what a signed-in session holds.
type Tokens struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
}

// NewUser is a user to be created. Agents have no email or password.
type NewUser struct {
	Kind         string
	Email        *string
	DisplayName  string
	PasswordHash *string
}

// Credentials are what a login is checked against.
type Credentials struct {
	UserID       uuid.UUID
	PasswordHash *string
}

// Invite is an open invitation to an organization.
type Invite struct {
	ID             uuid.UUID
	OrganizationID uuid.UUID
	Email          string
	Role           string
	Subdomain      string
}

type NewInvite struct {
	OrganizationID uuid.UUID
	Email          string
	Role           string
	TokenHash      string
	InvitedByID    uuid.UUID
	ExpiresAt      time.Time
}

type NewAPIToken struct {
	OrganizationID uuid.UUID
	UserID         uuid.UUID
	Name           string
	TokenHash      string
	Scopes         []string
	ExpiresAt      time.Time
}

// InviteLink is an organization's live invite link as its admins see it; the
// token itself is shown only when the link is made.
type InviteLink struct {
	Role          string    `json:"role"`
	CreatedAt     time.Time `json:"created_at"`
	ExpiresAt     time.Time `json:"expires_at"`
	CreatedByID   uuid.UUID `json:"created_by_id"`
	CreatedByName string    `json:"created_by_name"`
}

// OpenLink is what a live invite link leads to, as anyone holding it sees it.
type OpenLink struct {
	OrganizationID uuid.UUID `json:"-"`
	Role           string    `json:"-"`
	Subdomain      string    `json:"subdomain"`
	Name           string    `json:"name"`
	Logo           *string   `json:"logo"`
	ExpiresAt      time.Time `json:"expires_at"`
}

type NewInviteLink struct {
	OrganizationID uuid.UUID
	Role           string
	TokenHash      string
	CreatedByID    uuid.UUID
	ExpiresAt      time.Time
}
