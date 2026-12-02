// @ts-check
import { del, get, orgPath, patch, post } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/domain/projects/types.js').PlanKind} PlanKind
 * @typedef {import('@/domain/projects/types.js').Project} Project
 * @typedef {import('@/domain/projects/types.js').Initiative} Initiative
 */

/** @param {string} org @param {string} id */
const project = (org, id) => `${orgPath(org)}/projects/${id}`;
/** @param {string} org @param {PlanKind} kind @param {string} id */
const plan = (org, kind, id) => `${orgPath(org)}/${kind}/${id}`;

export const projectApi = {
  /** @param {string} org @param {string} [initiative] @returns {Promise<Project[]>} */
  list: (org, initiative) =>
    get(`${orgPath(org)}/projects${initiative ? `?initiative=${encodeURIComponent(initiative)}` : ''}`).then((r) => /** @type {any} */ (r).projects),
  /** @param {string} org @param {string} id @returns {Promise<Project>} */
  get: (org, id) => /** @type {any} */ (get(project(org, id))),
  /** @param {string} org @param {string} id @returns {Promise<import('@/domain/projects/types.js').ProjectItem[]>} */
  items: (org, id) => get(`${project(org, id)}/items`).then((r) => /** @type {any} */ (r).items),
  /** @param {string} org @returns {Promise<Initiative[]>} */
  initiatives: (org) => get(`${orgPath(org)}/initiatives`).then((r) => /** @type {any} */ (r).initiatives),
  /** @param {string} org @param {string} id @returns {Promise<Initiative>} */
  initiative: (org, id) => /** @type {any} */ (get(`${orgPath(org)}/initiatives/${id}`)),

  /** @param {string} org @param {object} body @returns {Promise<Project>} */
  createProject: (org, body) => /** @type {any} */ (post(`${orgPath(org)}/projects`, body)),
  /** @param {string} org @param {object} body @returns {Promise<Initiative>} */
  createInitiative: (org, body) => /** @type {any} */ (post(`${orgPath(org)}/initiatives`, body)),
  /** @param {string} org @param {PlanKind} kind @param {string} id @param {object} changes */
  update: (org, kind, id, changes) => patch(plan(org, kind, id), changes),
  /** @param {string} org @param {PlanKind} kind @param {string} id */
  remove: (org, kind, id) => del(plan(org, kind, id)),

  /** @param {string} org @param {string} id @param {object} body */
  createMilestone: (org, id, body) => post(`${project(org, id)}/milestones`, body),
  /** @param {string} org @param {string} id @param {string} milestone @param {object} body */
  updateMilestone: (org, id, milestone, body) => patch(`${project(org, id)}/milestones/${milestone}`, body),
  /** @param {string} org @param {string} id @param {string} milestone */
  removeMilestone: (org, id, milestone) => del(`${project(org, id)}/milestones/${milestone}`),

  /** @param {string} org @param {PlanKind} kind @param {string} id @returns {Promise<import('@/domain/projects/types.js').Update[]>} */
  updates: (org, kind, id) => get(`${plan(org, kind, id)}/updates`).then((r) => /** @type {any} */ (r).updates),
  /** @param {string} org @param {PlanKind} kind @param {string} id @param {{ health: import('@/domain/projects/types.js').Health, body: string }} update */
  postUpdate: (org, kind, id, update) => post(`${plan(org, kind, id)}/updates`, update),
  /** @param {string} org @param {string} id */
  removeUpdate: (org, id) => del(`${orgPath(org)}/updates/${id}`),
};
