// @ts-check
// Boards: views of work items by criteria, and the sprints of scrum boards.

/**
 * @typedef {'kanban' | 'scrum' | 'list' | 'calendar' | 'timeline'} BoardType
 *
 * @typedef {object} Column
 * @property {string} id
 * @property {string} name
 * @property {import('@/domain/issues/types.js').Status[]} statuses
 * @property {number | null} wip_min
 * @property {number | null} wip_max
 *
 * @typedef {{ id: string, name: string, type: BoardType, space: string, active_sprint: { id: string, name: string } | null }} BoardSummary
 * @typedef {{ card_fields: string[] }} BoardSettings
 * @typedef {BoardSummary & {
 *   request: string | null,
 *   criteria: import('@/domain/issues/types.js').Criteria,
 *   columns: Column[],
 *   settings: BoardSettings,
 *   permission: import('@/shared/domain/permission.js').Level,
 * }} Board
 * @typedef {{ name: string, type: BoardType, space: string, request?: string }} NewBoard
 *
 * @typedef {object} Sprint
 * @property {string} id
 * @property {string | null} board_id
 * @property {string} name
 * @property {string | null} goal
 * @property {'future' | 'active' | 'closed'} state
 * @property {string | null} start_at
 * @property {string | null} end_at
 * @property {number} done_count
 * @property {number} issue_count
 *
 * @typedef {{ cards: import('@/domain/issues/types.js').Card[], sprint?: Sprint, truncated: boolean }} Cards
 * @typedef {{ sprints: { sprint: Sprint, cards: import('@/domain/issues/types.js').Card[] }[], backlog: import('@/domain/issues/types.js').Card[], truncated: boolean }} Backlog
 */
export {};
