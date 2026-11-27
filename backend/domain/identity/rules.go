package identity

import (
	"net/mail"
	"regexp"
	"slices"
	"strings"
	"time"

	"app/shared/apperr"
)

const (
	SessionTTL = 30 * 24 * time.Hour
	InviteTTL  = 7 * 24 * time.Hour
	APIPrefix  = "pat_" // personal access token; recognisable to secret scanners
)

var subdomainRE = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`)

// CleanEmail normalises an email address and refuses anything else.
func CleanEmail(e string) (string, error) {
	e = strings.ToLower(strings.TrimSpace(e))
	if a, err := mail.ParseAddress(e); err != nil || a.Address != e {
		return "", apperr.InvalidError("a valid email is required")
	}
	return e, nil
}

// CleanRegistration checks what a new user gave and returns it normalised.
func CleanRegistration(email, password, name string) (string, string, error) {
	email, err := CleanEmail(email)
	if err != nil {
		return "", "", err
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return "", "", apperr.InvalidError("display_name is required")
	}
	if len(password) < 12 || len(password) > 72 { // 72 bytes is bcrypt's limit
		return "", "", apperr.InvalidError("password must be 12 to 72 bytes")
	}
	return email, name, nil
}

// CleanOrganization checks a new organization's subdomain and name.
func CleanOrganization(subdomain, name string) (string, error) {
	name = strings.TrimSpace(name)
	if !subdomainRE.MatchString(subdomain) || name == "" {
		return "", apperr.InvalidError("name and a lowercase DNS-safe subdomain are required")
	}
	return name, nil
}

func CheckInviteRole(role string) error {
	if !slices.Contains([]string{"owner", "admin", "member", "guest"}, role) {
		return apperr.InvalidError("role must be owner, admin, member or guest")
	}
	return nil
}

// CleanAgent checks a new agent's name and runtime.
func CleanAgent(name, runtime string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || !slices.Contains([]string{"claude_code", "opencode", "builtin_chat"}, runtime) {
		return "", apperr.InvalidError("name and a runtime of claude_code, opencode or builtin_chat are required")
	}
	return name, nil
}

func CheckAPIToken(name string, scopes []string, days int) error {
	if strings.TrimSpace(name) == "" || len(scopes) == 0 || days < 1 || days > 365 {
		return apperr.InvalidError("name, at least one scope and expires_in_days (1-365) are required")
	}
	for _, sc := range scopes {
		if !slices.Contains(Scopes, sc) {
			return apperr.InvalidError("unknown scope; valid: " + strings.Join(Scopes, ", "))
		}
	}
	return nil
}
