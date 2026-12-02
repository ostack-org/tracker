// @ts-check
import { del, get, orgPath, patch, post } from '@/infrastructure/http/client.js';

/** @typedef {import('@/domain/memory/types.js').Memory} Memory */

/** @param {string} org */
const base = (org) => `${orgPath(org)}/memory`;

export const memoryApi = {
  /** @param {string} org @param {import('@/domain/memory/types.js').MemoryFilter} f @returns {Promise<Memory[]>} */
  list(org, f) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
    const s = q.toString();
    return get(`${base(org)}${s ? `?${s}` : ''}`).then((r) => /** @type {{ memories: Memory[] }} */ (r).memories);
  },
  /** @param {string} org @param {object} body @returns {Promise<{ memory: Memory, duplicate: boolean, conflicts?: Memory[] }>} */
  create: (org, body) => /** @type {any} */ (post(base(org), body)),
  /** Lets agents recall a candidate an agent proposed. @param {string} org @param {string} id */
  approve: (org, id) => post(`${base(org)}/${id}/approve`),
  /** @param {string} org @param {string} id @param {object} changes */
  update: (org, id, changes) => patch(`${base(org)}/${id}`, changes),
  /** @param {string} org @param {string} id */
  remove: (org, id) => del(`${base(org)}/${id}`),
};
