// @ts-check
// The domain language of identity.
export { agentScopes, isExpired, tokenLifetimes, tokenProblem, tokenScopes } from './apiTokens.js';
export { inviteUrl, logoProblem, logoUrl, maxLogoBytes, setupSteps, subdomainFor, subdomainPattern } from './setup.js';
export { canContribute, isOrgAdmin } from './roles.js';
export { searchMembers } from './members.js';

/**
 * @typedef {import('./types.js').Me} Me
 * @typedef {import('./types.js').Member} Member
 * @typedef {import('./types.js').Org} Org
 * @typedef {import('./apiTokens.js').ApiToken} ApiToken
 * @typedef {import('./apiTokens.js').NewApiToken} NewApiToken
 * @typedef {import('./agentSetup.js').AgentTarget} AgentTarget
 * @typedef {import('./setup.js').InviteLink} InviteLink
 * @typedef {import('./setup.js').OpenLink} OpenLink
 * @typedef {import('./setup.js').SetupInput} SetupInput
 */
