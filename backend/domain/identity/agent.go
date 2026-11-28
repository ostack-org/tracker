package identity

import (
	"regexp"
	"strings"
)

// Agents people connect with their own API tokens. Anything else that names
// itself is recorded as a generic agent.
var knownAgents = map[string]string{
	"claude-code": "claude_code", "claude_code": "claude_code", "claude": "claude_code",
	"codex": "codex", "opencode": "opencode", "cursor": "cursor", "gemini": "gemini",
	"gemini-cli": "gemini", "copilot": "copilot", "windsurf": "windsurf", "aider": "aider",
}

var agentToken = regexp.MustCompile(`^[a-z][a-z0-9_-]*`)

// Agent turns what a client calls itself ("claude-code/2.1 (cli)", "Codex")
// into a runtime id such as claude_code, "agent" when unknown, or "" for none.
func Agent(name string) string {
	name = strings.ToLower(strings.TrimSpace(name))
	if name == "" {
		return ""
	}
	id := agentToken.FindString(name)
	if a, ok := knownAgents[id]; ok {
		return a
	}
	return "agent"
}
