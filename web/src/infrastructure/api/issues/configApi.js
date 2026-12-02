// @ts-check
// An organization's work item templates, and what a space adds to them.
import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/domain/issues/types.js').ConfigKind} ConfigKind
 * @typedef {import('@/domain/issues/types.js').LayoutItem} LayoutItem
 */

/** @type {Record<ConfigKind, string>} */
const paths = { types: 'issue-types', statuses: 'statuses', priorities: 'priorities' };
/** `space` is empty for the organization's own settings. @param {string | undefined} space */
const query = (space) => (space ? `?space=${space}` : '');

export const configApi = {
  /** @param {string} org @param {string} space @returns {Promise<import('@/domain/issues/types.js').IssueConfig>} */
  issueConfig: (org, space) => /** @type {any} */ (get(`${orgPath(org)}/issue-config?space=${space}`)),
  /** @param {string} org @param {string} space @returns {Promise<import('@/domain/issues/types.js').Layout>} */
  layout: (org, space) => /** @type {any} */ (get(`${orgPath(org)}/field-layout${query(space)}`)),
  /** @param {string} org @param {string | undefined} space @param {LayoutItem[]} items */
  saveLayout: (org, space, items) => put(`${orgPath(org)}/field-layout${query(space)}`, { items }),
  /** @param {string} org @param {string | undefined} space */
  resetLayout: (org, space) => del(`${orgPath(org)}/field-layout${query(space)}`),
  /** @param {string} org @param {object} body */
  createField: (org, body) => post(`${orgPath(org)}/fields`, body),
  /** @param {string} org @param {string} id @param {object} body */
  updateField: (org, id, body) => patch(`${orgPath(org)}/fields/${id}`, body),
  /** @param {string} org @param {string | undefined} space @param {string} id */
  removeField: (org, space, id) => del(`${orgPath(org)}/fields/${id}${query(space)}`),
  /** @param {string} org @param {ConfigKind} kind @param {object} body */
  create: (org, kind, body) => post(`${orgPath(org)}/${paths[kind]}`, body),
  /** @param {string} org @param {ConfigKind} kind @param {string} id @param {object} body */
  update: (org, kind, id, body) => patch(`${orgPath(org)}/${paths[kind]}/${id}`, body),
  /** @param {string} org @param {string | undefined} space @param {ConfigKind} kind @param {string} id */
  remove: (org, space, kind, id) => del(`${orgPath(org)}/${paths[kind]}/${id}${query(space)}`),
  /** @param {string} org @returns {Promise<import('@/domain/issues/types.js').LinkType[]>} */
  linkTypes: (org) =>
    /** @type {Promise<{ link_types: import('@/domain/issues/types.js').LinkType[] }>} */ (
      get(`${orgPath(org)}/link-types`)
    ).then((r) => r.link_types),
};
