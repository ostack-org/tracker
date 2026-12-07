// @ts-check
// Coding agents people connect with their own tokens, by the runtime id the
// server records (claude_code, codex, ...). Unknown ids read as "Agent".

/** @typedef {{ id: string, name: string }} AgentKind */

/** @type {Record<string, string>} */
const known = {
  claude_code: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  cursor: 'Cursor',
  gemini: 'Gemini CLI',
  copilot: 'Copilot',
  windsurf: 'Windsurf',
  aider: 'Aider',
};

/**
 * @param {string} id
 * @returns {AgentKind}
 */
export const agentKind = (id) => ({ id, name: known[id] ?? 'Agent' });
