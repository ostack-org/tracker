// How to connect Claude Code to ostack tracker. Pure text: the page supplies the
// server's address, and the token when one was just created.

export interface AgentTarget {
  /** Where the web app is served; it proxies the API. */
  origin: string;
  org: string;
  /** Default space key for new tasks; may be empty. */
  space: string;
  /** The secret, if just created; otherwise a placeholder variable. */
  token: string | null;
}

/** The environment variable the instructions keep the token in. */
export const TOKEN_VAR = 'SYNCROOM_TOKEN';

// Unset, the shell stops with this message instead of sending an empty token.
const tokenOf = (t: AgentTarget) => t.token ?? `\${${TOKEN_VAR}:?set it to your token first}`;
const spaceKey = (t: AgentTarget) => t.space.trim().toUpperCase();

export function mcpUrl(t: AgentTarget): string {
  const base = `${t.origin}/v1/orgs/${encodeURIComponent(t.org)}/mcp`;
  const space = spaceKey(t);
  return space ? `${base}?space=${encodeURIComponent(space)}` : base;
}

/** Remote MCP for one person: nothing to install. One line, so pasting can't split it. */
export const remoteCommand = (t: AgentTarget) =>
  `claude mcp add --transport http tasks "${mcpUrl(t)}" ` +
  `--header "Authorization: Bearer ${tokenOf(t)}"`;

/** A project's .mcp.json, safe to commit: each person sets the variable. */
export const projectConfig = (t: AgentTarget) =>
  JSON.stringify(
    {
      mcpServers: {
        tasks: {
          type: 'http',
          url: mcpUrl(t),
          headers: { Authorization: 'Bearer ${' + TOKEN_VAR + '}' },
        },
      },
    },
    null,
    2,
  );

/** Local MCP through the `tm` command line, which also enables auto-tracking. */
export function localCommands(t: AgentTarget): string {
  const space = spaceKey(t) ? ` --space ${spaceKey(t)}` : '';
  return [
    'make cli && export PATH="$PWD/backend/bin:$PATH"',
    `tm init --server ${t.origin} --org ${t.org} --token ${tokenOf(t)}${space}`,
    'claude mcp add tasks -- tm mcp',
  ].join('\n');
}

/** Claude Code hooks that log edited files under the active task. */
export const trackingHooks = JSON.stringify(
  {
    hooks: {
      SessionStart: [{ hooks: [{ type: 'command', command: 'tm hook' }] }],
      PostToolUse: [
        {
          matcher: 'Edit|Write|MultiEdit|NotebookEdit',
          hooks: [{ type: 'command', command: 'tm hook' }],
        },
      ],
      Stop: [{ hooks: [{ type: 'command', command: 'tm hook' }] }],
    },
  },
  null,
  2,
);
