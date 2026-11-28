// Coding agents people connect with their own tokens, by the runtime id the
// server records (claude_code, codex, ...). Unknown ids read as "Agent".

export interface AgentKind {
  id: string;
  name: string;
}

const known: Record<string, string> = {
  claude_code: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  cursor: 'Cursor',
  gemini: 'Gemini CLI',
  copilot: 'Copilot',
  windsurf: 'Windsurf',
  aider: 'Aider',
};

export const agentKind = (id: string): AgentKind => ({ id, name: known[id] ?? 'Agent' });
