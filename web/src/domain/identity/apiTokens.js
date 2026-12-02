// @ts-check
// API tokens let the command line and agents act as you, limited to their
// scopes. The secret is shown once, when the token is created.

/**
 * @typedef {object} ApiToken
 * @property {string} id
 * @property {string} user_id
 * @property {string} name
 * @property {string[]} scopes
 * @property {string | null} expires_at
 * @property {string | null} last_used_at
 *
 * @typedef {{ name: string, scopes: string[], expires_in_days: number }} NewApiToken
 */

/** The scopes a token can carry today, with what each one allows. */
export const tokenScopes = /** @type {const} */ ([
  { value: 'org:read', label: 'Read the organization', help: 'Members and settings' },
  { value: 'spaces:read', label: 'Read spaces', help: 'Spaces, boards and documents' },
  { value: 'spaces:write', label: 'Change spaces', help: 'Create and edit spaces and boards' },
  { value: 'issues:read', label: 'Read work items', help: 'Required for the MCP server' },
  { value: 'issues:write', label: 'Change work items', help: 'Create, edit, move and comment' },
  { value: 'memory:read', label: 'Recall memory', help: "Search the team's decisions, lessons and documents" },
  { value: 'memory:write', label: 'Remember', help: 'Keep, edit and forget memories' },
]);

/** What an agent needs to track its work; the same as `tm init` asks for. */
export const agentScopes = ['org:read', 'spaces:read', 'issues:read', 'issues:write', 'memory:read', 'memory:write'];

export const tokenLifetimes = /** @type {const} */ ([
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
]);

/**
 * Why a new token can't be created yet, or null.
 * @param {NewApiToken} t
 * @returns {string | null}
 */
export function tokenProblem(t) {
  if (!t.name.trim()) return 'Give the token a name';
  if (!t.scopes.length) return 'Pick at least one scope';
  return null;
}

/**
 * Admins also see agents' tokens; a person manages only their own here.
 * @param {ApiToken[]} all
 * @param {string | undefined} userId
 */
export const ownTokens = (all, userId) => all.filter((t) => t.user_id === userId);

/** A token past its expiry date no longer works. @param {ApiToken} t */
export const isExpired = (t, now = Date.now()) => !!t.expires_at && new Date(t.expires_at).getTime() <= now;
