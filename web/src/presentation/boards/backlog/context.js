// @ts-check
// What a backlog's sections share: the backlog-view around them.

/**
 * @typedef {object} BacklogContext
 * @property {() => string} org
 * @property {() => string} boardLink
 * @property {ReturnType<typeof import('@/application/boards/useBacklogPlan.js').useBacklogPlan>} plan
 * @property {import('../use-card-drag.js').CardDrag} drag
 * @property {ReturnType<typeof import('@/application/boards/useQuickAdd.js').useQuickAdd>} quick
 * @property {ReturnType<typeof import('@/application/boards/useSprintForm.js').useSprintForm>} sprintForm
 * @property {import('@ostack/core/reactive/signals.js').Signal<Record<string, boolean>>} collapsed
 * @property {(to: string) => void} drop
 * @property {(key: string) => void} open
 */

/** @param {Element} el @returns {BacklogContext} */
export function useBacklogContext(el) {
  const host = /** @type {(Element & { context?: BacklogContext }) | null} */ (el.closest('backlog-view'));
  if (!host?.context) throw new Error('This part belongs inside a backlog-view');
  return host.context;
}
