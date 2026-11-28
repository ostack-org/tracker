package memory

import (
	"regexp"

	"app/shared/apperr"
)

// pmState are patterns of transient work-item state: what an issue's status
// is, who it is assigned to now. Memory never keeps it; it goes stale at the
// next change and the issues context always has the current truth.
var pmState = []*regexp.Regexp{
	regexp.MustCompile(`(?i)\b[A-Z][A-Z0-9_]*-[0-9]+\s+(is|was|has been|got)\s+(now\s+)?(in progress|in review|done|closed|resolved|blocked|to do|todo|reopened|unassigned)\b`),
	regexp.MustCompile(`(?i)\b(status|state)\s*(:|=|is now|changed to|moved to)\s*(to do|todo|in progress|in review|done|closed|blocked|open)\b`),
	regexp.MustCompile(`(?i)\b(moved|transitioned)\s+(it\s+)?to\s+(to do|in progress|in review|done|closed)\b`),
	regexp.MustCompile(`(?i)\bcurrently\s+(assigned to|in progress|in review|blocked|being worked on)\b`),
}

// CheckState refuses text that records an issue's current status or
// assignment.
func CheckState(s string) error {
	for _, re := range pmState {
		if re.MatchString(s) {
			return apperr.InvalidError("this looks like issue status or assignment, which changes and always comes from the issue itself; remember the decision or lesson behind it instead")
		}
	}
	return nil
}
