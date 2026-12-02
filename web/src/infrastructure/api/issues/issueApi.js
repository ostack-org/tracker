// @ts-check
import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/domain/issues/types.js').Card} Card
 * @typedef {import('@/domain/issues/types.js').Comment} Comment
 * @typedef {import('@/domain/issues/types.js').Criteria} Criteria
 * @typedef {import('@/domain/issues/types.js').HistoryEntry} HistoryEntry
 * @typedef {import('@/domain/issues/types.js').Issue} Issue
 * @typedef {import('@/domain/issues/types.js').Links} Links
 * @typedef {import('@/domain/issues/types.js').NewIssue} NewIssue
 * @typedef {import('@/domain/issues/types.js').SearchResult} SearchResult
 * @typedef {import('@/domain/issues/types.js').Transition} Transition
 * @typedef {{ criteria: Criteria, order?: 'updated' | 'rank', limit: number, cursor?: string }} SearchBody
 */

/** @param {string} org @param {string} key */
const item = (org, key) => `${orgPath(org)}/issues/${key}`;

export const issueApi = {
  /** @param {string} org @param {string} key @returns {Promise<Issue>} */
  get: (org, key) => /** @type {any} */ (get(item(org, key))),
  /** @param {string} org @param {string} space @param {NewIssue} issue @returns {Promise<Issue>} */
  create: (org, space, issue) => /** @type {any} */ (post(`${orgPath(org)}/spaces/${space}/issues`, issue)),
  /** @param {string} org @param {string} key @param {object} changes @returns {Promise<Issue>} */
  update: (org, key, changes) => /** @type {any} */ (patch(item(org, key), changes)),
  /** @param {string} org @param {string} key */
  remove: (org, key) => del(item(org, key)),
  /** @param {string} org @param {string} key @returns {Promise<Transition[]>} */
  transitions: (org, key) =>
    /** @type {Promise<{ transitions: Transition[] }>} */ (get(`${item(org, key)}/transitions`)).then(
      (r) => r.transitions,
    ),
  /** @param {string} org @param {string} key @param {string} transition @param {number | undefined} version @param {string} [comment] */
  transition: (org, key, transition, version, comment) =>
    post(`${item(org, key)}/transitions`, { transition, version, comment }),
  /** @param {string} org @param {string} key @returns {Promise<Comment[]>} */
  comments: (org, key) =>
    /** @type {Promise<{ comments: Comment[] }>} */ (get(`${item(org, key)}/comments`)).then((r) => r.comments),
  /** @param {string} org @param {string} key @param {string} body */
  addComment: (org, key, body) => post(`${item(org, key)}/comments`, { body }),
  /** @param {string} org @param {string} key @param {string} id */
  removeComment: (org, key, id) => del(`${item(org, key)}/comments/${id}`),
  /** @param {string} org @param {string} key @returns {Promise<Links>} */
  links: (org, key) => /** @type {any} */ (get(`${item(org, key)}/links`)),
  /** @param {string} org @param {string} key @param {string} type @param {string} issue */
  addLink: (org, key, type, issue) => post(`${item(org, key)}/links`, { type, issue }),
  /** @param {string} org @param {string} key @param {string} id */
  removeLink: (org, key, id) => del(`${item(org, key)}/links/${id}`),
  /** @param {string} org @param {string} key @param {boolean} on */
  setWatching: (org, key, on) => (on ? put(`${item(org, key)}/watchers`) : del(`${item(org, key)}/watchers`)),
  /** @param {string} org @param {string} key @returns {Promise<HistoryEntry[]>} */
  history: (org, key) =>
    /** @type {Promise<{ history: HistoryEntry[] }>} */ (get(`${item(org, key)}/history`)).then((r) => r.history),
  /** @param {string} org @param {SearchBody} body @returns {Promise<SearchResult>} */
  search: (org, body) => /** @type {any} */ (post(`${orgPath(org)}/search`, body)),
  /**
   * Every issue matching the criteria, up to max, a page at a time.
   * @param {string} org
   * @param {Criteria} criteria
   * @param {number} [max]
   * @param {'updated' | 'rank'} [order]
   * @returns {Promise<Card[]>}
   */
  async searchAll(org, criteria, max = 500, order = 'updated') {
    /** @type {Card[]} */
    const out = [];
    /** @type {string | null} */
    let cursor = '';
    while (cursor !== null && out.length < max) {
      const r = await issueApi.search(org, { criteria, order, limit: 100, cursor: cursor || undefined });
      out.push(...r.issues);
      cursor = r.next;
    }
    return out;
  },
};
