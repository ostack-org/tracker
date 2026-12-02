// @ts-check
// Workflows and the scheme that picks one per work type in a space.
import { del, get, orgPath, post, put } from '@/infrastructure/http/client.js';

/** @param {string | undefined} space */
const query = (space) => (space ? `?space=${space}` : '');

export const workflowApi = {
  /** @param {string} org @param {string} space @returns {Promise<import('@/domain/issues/workflows.js').WorkflowList>} */
  list: (org, space) => /** @type {any} */ (get(`${orgPath(org)}/workflows${query(space)}`)),
  /** @param {string} org @param {object} body */
  create: (org, body) => post(`${orgPath(org)}/workflows`, body),
  /** @param {string} org @param {string} id @param {object} body */
  save: (org, id, body) => put(`${orgPath(org)}/workflows/${id}`, body),
  /** @param {string} org @param {string | undefined} space @param {string} id */
  remove: (org, space, id) => del(`${orgPath(org)}/workflows/${id}${query(space)}`),
  /** @param {string} org @param {string} id */
  makeDefault: (org, id) => post(`${orgPath(org)}/workflows/${id}/default`, {}),
  /** @param {string} org @param {string} space @param {import('@/domain/issues/workflows.js').WorkflowScheme} scheme */
  setScheme: (org, space, scheme) => put(`${orgPath(org)}/spaces/${space}/workflow-scheme`, scheme),
};
