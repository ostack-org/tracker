// @ts-check
import { del, get, orgPath, patch, post } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/domain/spaces/types.js').Space} Space
 * @typedef {import('@/domain/spaces/types.js').SpaceRole} SpaceRole
 */

/** @param {string} org @param {string} key */
const spacePath = (org, key) => `${orgPath(org)}/spaces/${key}`;

export const spacesApi = {
  /** @param {string} org */
  list: (org) => /** @type {Promise<{ spaces: Space[] }>} */ (get(`${orgPath(org)}/spaces`)).then((r) => r.spaces),
  /** @param {string} org @param {string} key */
  get: (org, key) => /** @type {Promise<Space>} */ (get(spacePath(org, key))),
  /** @param {string} org @param {import('@/domain/spaces/types.js').NewSpace} space */
  create: (org, space) => /** @type {Promise<Space>} */ (post(`${orgPath(org)}/spaces`, space)),
  /** @param {string} org @param {string} key @param {import('@/domain/spaces/types.js').SpaceChanges} changes */
  update: (org, key, changes) => /** @type {Promise<Space>} */ (patch(spacePath(org, key), changes)),
  /** @param {string} org @param {string} key */
  join: (org, key) => /** @type {Promise<Space>} */ (post(`${spacePath(org, key)}/join`)),
  /** @param {string} org @param {string} key */
  leave: (org, key) => /** @type {Promise<Space>} */ (post(`${spacePath(org, key)}/leave`)),
  /** @param {string} org @param {string} key @param {boolean} archived */
  setArchived: (org, key, archived) => post(`${spacePath(org, key)}/${archived ? 'archive' : 'restore'}`),

  /** @param {string} org @param {string} key */
  members: (org, key) =>
    /** @type {Promise<{ members: import('@/domain/spaces/types.js').SpaceMember[] }>} */ (
      get(`${spacePath(org, key)}/members`)
    ).then((r) => r.members),
  /** @param {string} org @param {string} key @param {{ role: SpaceRole, user_id?: string, group_id?: string }} member */
  addMember: (org, key, member) =>
    /** @type {Promise<{ id: string }>} */ (post(`${spacePath(org, key)}/members`, member)),
  /** @param {string} org @param {string} key @param {string} id @param {SpaceRole} role */
  setMemberRole: (org, key, id, role) => patch(`${spacePath(org, key)}/members/${id}`, { role }),
  /** @param {string} org @param {string} key @param {string} id */
  removeMember: (org, key, id) => del(`${spacePath(org, key)}/members/${id}`),

  /** @param {string} org */
  groups: (org) =>
    /** @type {Promise<{ groups: import('@/domain/spaces/types.js').Group[] }>} */ (get(`${orgPath(org)}/groups`)).then(
      (r) => r.groups,
    ),
};
