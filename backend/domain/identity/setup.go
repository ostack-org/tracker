package identity

import (
	"regexp"
	"strings"
	"time"
)

const (
	// InviteLinkTTL keeps a shared link short-lived: it works for anyone who has it.
	InviteLinkTTL = 24 * time.Hour
	// InviteLinkRole is the role a link grants; admins promote people afterwards.
	InviteLinkRole = "member"
	// SetupRole is the role of the person who sets up the install.
	SetupRole = "owner"
)

var nonSubdomain = regexp.MustCompile(`[^a-z0-9]+`)

// SubdomainFor derives an organization's subdomain from its name, so the
// person setting up an install names it only once.
func SubdomainFor(name string) string {
	s := strings.Trim(nonSubdomain.ReplaceAllString(strings.ToLower(name), "-"), "-")
	if len(s) > 63 {
		s = strings.TrimRight(s[:63], "-")
	}
	if s == "" {
		return "org"
	}
	return s
}
