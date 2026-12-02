// @ts-check
// What a timeline's header, grid and rows share: the project-timeline around them.

/** The width of the work item and status columns. */
export const LEFT = 440;

/**
 * @typedef {object} TimelineContext
 * @property {ReturnType<typeof import('@/application/projects/useTimeline.js').useTimeline>} model
 * @property {ReturnType<typeof import('@/application/projects/useTimelineDates.js').useTimelineDates>} dates
 * @property {ReturnType<typeof import('./use-bar-drag.js').useBarDrag>} bars
 * @property {() => boolean} editable
 * @property {(row: import('@/domain/projects/timelineRows.js').Row) => void} openRow
 */

/** @param {Element} el @returns {TimelineContext} */
export function useTimelineContext(el) {
  const host = /** @type {(Element & { context?: TimelineContext }) | null} */ (el.closest('project-timeline'));
  if (!host?.context) throw new Error('This part belongs inside a project-timeline');
  return host.context;
}
