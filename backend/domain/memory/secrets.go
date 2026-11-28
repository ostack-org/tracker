package memory

import (
	"regexp"

	"app/shared/apperr"
)

// secrets are patterns of credentials that must never be remembered: memory
// is shared and lands in agents' prompts.
var secrets = []*regexp.Regexp{
	regexp.MustCompile(`\bpat_[A-Za-z0-9_-]{16,}`),                             // Syncroom tokens
	regexp.MustCompile(`\b(sk|rk)-[A-Za-z0-9_-]{20,}`),                         // OpenAI, Anthropic and others
	regexp.MustCompile(`\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}`), // GitHub
	regexp.MustCompile(`\b(AKIA|ASIA)[0-9A-Z]{16}\b`),                          // AWS access keys
	regexp.MustCompile(`\bxox[abprs]-[A-Za-z0-9-]{10,}`),                       // Slack
	regexp.MustCompile(`\bAIza[0-9A-Za-z_-]{35}\b`),                            // Google API keys
	regexp.MustCompile(`-----BEGIN [A-Z ]*PRIVATE KEY-----`),
	regexp.MustCompile(`\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}`), // JWTs
	regexp.MustCompile(`(?i)\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["']?[^\s"']{8,}`),
	regexp.MustCompile(`(?i)\b[a-z][a-z0-9+.-]*://[^/\s:@]+:[^/\s@]+@`), // credentials in a URL
}

// CheckSecrets refuses text that looks like it holds a credential.
func CheckSecrets(s string) error {
	for _, re := range secrets {
		if re.MatchString(s) {
			return apperr.InvalidError("this looks like it contains a secret (a token, key or password); memory never keeps secrets")
		}
	}
	return nil
}
