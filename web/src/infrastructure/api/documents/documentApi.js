// @ts-check
import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client.js';

/** @typedef {import('@/domain/documents/types.js').Doc} Doc */

/** @param {string} org @param {string} key */
const space = (org, key) => `${orgPath(org)}/spaces/${key}`;
/** @param {string} org @param {string} key @param {string} id */
const doc = (org, key, id) => `${space(org, key)}/documents/${id}`;
/** @param {string} org @param {string} key @param {string} id */
const group = (org, key, id) => `${space(org, key)}/document-groups/${id}`;

export const documentApi = {
  /** @param {string} org @param {string} key @returns {Promise<import('@/domain/documents/types.js').DocTree>} */
  tree: (org, key) => /** @type {any} */ (get(`${space(org, key)}/documents`)),
  /** @param {string} org @param {string} key @param {string} id @returns {Promise<Doc>} */
  get: (org, key, id) => /** @type {any} */ (get(doc(org, key, id))),
  /** @param {string} org @param {string} key @param {string | null} groupId @returns {Promise<Doc>} */
  create: (org, key, groupId) => /** @type {any} */ (post(`${space(org, key)}/documents`, { title: '', group_id: groupId })),
  /** @param {string} org @param {string} key @param {string} id @param {object} changes @returns {Promise<Doc>} */
  update: (org, key, id, changes) => /** @type {any} */ (patch(doc(org, key, id), changes)),
  /** @param {string} org @param {string} key @param {string} id */
  remove: (org, key, id) => del(doc(org, key, id)),
  /** @param {string} org @param {string} key @param {string} name @returns {Promise<import('@/domain/documents/types.js').DocGroup>} */
  createGroup: (org, key, name) => /** @type {any} */ (post(`${space(org, key)}/document-groups`, { name })),
  /** @param {string} org @param {string} key @param {string} id @param {{ name?: string, position?: number }} changes */
  updateGroup: (org, key, id, changes) => patch(group(org, key, id), changes),
  /** @param {string} org @param {string} key @param {string} id */
  removeGroup: (org, key, id) => del(group(org, key, id)),
  /** @param {string} org @param {string} key @param {boolean} enabled */
  setTab: (org, key, enabled) => put(`${space(org, key)}/documents-tab`, { enabled }),
};
