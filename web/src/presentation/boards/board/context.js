// @ts-check
// What a board's columns and swimlanes share: the board-view around them.

/**
 * @typedef {object} BoardContext
 * @property {import('../use-card-drag.js').CardDrag} drag
 * @property {() => boolean} canEdit
 * @property {() => { fields?: string[], custom: import('@/domain/issues/types.js').Field[] }} cardProps
 * @property {(column: string, shown: import('@/domain/issues/types.js').Card[]) => void} drop onto a column's cards, as shown in the list that received the drop
 * @property {(key: string) => void} open
 * @property {() => import('@/domain/boards/types.js').Column[]} columns the board's columns, in order
 * @property {(key: string, column: string) => void} moveTo moves a card to the end of a column: the keyboard's way to drag
 * @property {(key: string) => import('@/domain/agents/run.js').AgentRun | null} agentRun the coding agent's run a card shows, if any
 */

/** @param {Element} el @returns {BoardContext} */
export function useBoardContext(el) {
  const host = /** @type {(Element & { context?: BoardContext }) | null} */ (el.closest('board-view'));
  if (!host?.context) throw new Error('This part belongs inside a board-view');
  return host.context;
}
