// @ts-check
import { api, del, get, orgPath, post } from '@/infrastructure/http/client.js';

/** @typedef {import('@/infrastructure/http/client.js').Tokens} Tokens */

export const identityApi = {
  me: () => /** @type {Promise<import('@/domain/identity/types.js').Me>} */ (get('/v1/me')),
  /** @param {string} email @param {string} password */
  login: (email, password) => /** @type {Promise<Tokens>} */ (post('/v1/auth/login', { email, password })),
  /** @param {string} email @param {string} password @param {string} display_name @param {string} [invite_link] */
  register: (email, password, display_name, invite_link) =>
    post('/v1/auth/register', { email, password, display_name, invite_link }),
  // Signing out must not try to refresh an already dead session.
  logout: () => api('POST', '/v1/auth/logout', {}, false),
  /** @param {string} subdomain @param {string} name */
  createOrg: (subdomain, name) => post('/v1/orgs', { subdomain, name }),
  /** @param {string} org */
  members: (org) =>
    /** @type {Promise<{ members: import('@/domain/identity/types.js').Member[] }>} */ (
      get(`${orgPath(org)}/members`)
    ).then((r) => r.members),
  /** @param {string} org */
  tokens: (org) =>
    /** @type {Promise<{ tokens: import('@/domain/identity/apiTokens.js').ApiToken[] | null }>} */ (
      get(`${orgPath(org)}/tokens`)
    ).then((r) => r.tokens ?? []),
  /** @param {string} org @param {import('@/domain/identity/apiTokens.js').NewApiToken} t */
  createToken: (org, t) => /** @type {Promise<{ id: string, token: string }>} */ (post(`${orgPath(org)}/tokens`, t)),
  /** @param {string} org @param {string} id */
  revokeToken: (org, id) => del(`${orgPath(org)}/tokens/${id}`),
};
