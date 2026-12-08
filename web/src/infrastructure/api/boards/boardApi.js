// @ts-check
import { del, get, orgPath, patch, post, put } from '@/infrastructure/http/client.js';

/**
 * @typedef {import('@/domain/boards/types.js').Board} Board
 * @typedef {import('@/domain/boards/placement.js').Position} Position
 */

/** @param {string} org @param {string} id */
const board = (org, id) => `${orgPath(org)}/boards/${id}`;
/** @param {string} org @param {string} id */
const sprint = (org, id) => `${orgPath(org)}/sprints/${id}`;

export const boardApi = {
  /** @param {string} org @param {string} [space] @returns {Promise<import('@/domain/boards/types.js').BoardSummary[]>} */
  list: (org, space) =>
    get(`${orgPath(org)}/boards${space ? `?space=${space}` : ''}`).then((r) => /** @type {any} */ (r).boards),
  /** @param {string} org @param {string} id @returns {Promise<Board>} */
  get: (org, id) => /** @type {any} */ (get(board(org, id))),
  /** @param {string} org @param {import('@/domain/boards/types.js').NewBoard} body @returns {Promise<Board>} */
  create: (org, body) => /** @type {any} */ (post(`${orgPath(org)}/boards`, body)),
  /** @param {string} org @param {string} id @param {object} changes */
  update: (org, id, changes) => patch(board(org, id), changes),
  /** @param {string} org @param {string} id @param {object[]} columns */
  setColumns: (org, id, columns) => put(`${board(org, id)}/columns`, { columns }),
  /** @param {string} org @param {string} id */
  remove: (org, id) => del(board(org, id)),

  /** @param {string} org @param {string} id @returns {Promise<import('@/domain/boards/types.js').Cards>} */
  cards: (org, id) => /** @type {any} */ (get(`${board(org, id)}/cards`)),
  /** @param {string} org @param {string} id @param {{ issue: string, column: string } & Position} move */
  move: (org, id, move) => post(`${board(org, id)}/move`, move),

  /** @param {string} org @param {string} id @returns {Promise<import('@/domain/boards/types.js').Backlog>} */
  backlog: (org, id) => /** @type {any} */ (get(`${board(org, id)}/backlog`)),
  /** @param {string} org @param {string} id @param {string[]} issues */
  moveToBacklog: (org, id, issues) => post(`${board(org, id)}/backlog/issues`, { issues }),
  /** @param {string} org @param {string[]} issues @param {Position} pos */
  rank: (org, issues, pos) => post(`${orgPath(org)}/rank`, { issues, before: pos.before, after: pos.after }),

  /** @param {string} org @param {string} id @param {string} states @returns {Promise<import('@/domain/boards/types.js').Sprint[]>} */
  sprints: (org, id, states) => get(`${board(org, id)}/sprints?state=${states}`).then((r) => /** @type {any} */ (r).sprints),
  /** @param {string} org @param {string} id @param {{ name?: string, goal?: string, start_at?: string, end_at?: string }} body @returns {Promise<import('@/domain/boards/types.js').Sprint>} */
  createSprint: (org, id, body) => /** @type {any} */ (post(`${board(org, id)}/sprints`, body)),
  /** @param {string} org @param {string} id @param {{ name?: string, goal?: string, start_at?: string, end_at?: string }} changes */
  updateSprint: (org, id, changes) => patch(sprint(org, id), changes),
  /** @param {string} org @param {string} id */
  deleteSprint: (org, id) => del(sprint(org, id)),
  /** @param {string} org @param {string} id @param {{ start_at: string, end_at: string }} period */
  startSprint: (org, id, period) => post(`${sprint(org, id)}/start`, period),
  /** @param {string} org @param {string} id @param {string} moveTo */
  completeSprint: (org, id, moveTo) => post(`${sprint(org, id)}/complete`, { move_to: moveTo }),
  /** @param {string} org @param {string} id @param {string[]} issues */
  moveToSprint: (org, id, issues) => post(`${sprint(org, id)}/issues`, { issues }),
};
