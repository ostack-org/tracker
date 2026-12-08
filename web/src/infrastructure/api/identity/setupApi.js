// @ts-check
// First-run setup, sign-up, invite links and the organization's name and logo.
import { api, del, get, orgPath, patch, post } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/infrastructure/http/client.js').Tokens} Tokens
 * @typedef {import('@/domain/identity/setup.js').InviteLink} InviteLink
 * @typedef {import('@/domain/identity/setup.js').OpenLink} OpenLink
 */

export const setupApi = {
  status: () => /** @type {Promise<import('@/domain/identity/setup.js').SetupStatus>} */ (get('/v1/setup')),
  /** @param {import('@/domain/identity/setup.js').SetupInput} input */
  setUp: (input) =>
    /** @type {Promise<{ tokens: Tokens, organization: string }>} */ (post('/v1/setup', input)),
  /** @param {import('@/domain/identity/setup.js').SetupInput} input */
  signUp: (input) =>
    /** @type {Promise<{ tokens: Tokens, organization: string }>} */ (post('/v1/signup', input)),

  /** @param {string} org */
  inviteLink: (org) =>
    /** @type {Promise<{ link: InviteLink | null }>} */ (get(`${orgPath(org)}/invite-link`)).then((r) => r.link),
  /** @param {string} org */
  createInviteLink: (org) =>
    /** @type {Promise<{ token: string, link: InviteLink }>} */ (post(`${orgPath(org)}/invite-link`)),
  /** @param {string} org */
  revokeInviteLink: (org) => del(`${orgPath(org)}/invite-link`),
  /** @param {string} token */
  openLink: (token) => /** @type {Promise<OpenLink>} */ (get(`/v1/invite-links/${encodeURIComponent(token)}`)),
  /** @param {string} token */
  join: (token) =>
    /** @type {Promise<{ organization: string }>} */ (post(`/v1/invite-links/${encodeURIComponent(token)}/join`)),

  /** @param {string} org @param {string} name */
  rename: (org, name) => patch(orgPath(org), { name }),
  /** @param {string} org @param {Blob} file */
  setLogo: (org, file) =>
    /** @type {Promise<{ logo: string }>} */ (api('PUT', `${orgPath(org)}/logo`, file)).then((r) => r.logo),
  /** @param {string} org */
  deleteLogo: (org) => del(`${orgPath(org)}/logo`),
};
