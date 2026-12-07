// @ts-check
// What happens to work items, for the contexts that show them to react to.
import { invalidate } from '@ostack/core/query/index.js';
import { createEvent } from '@/shared/lib/event.js';

/** A work item was created, changed or removed. @type {ReturnType<typeof createEvent<void>>} */
export const workItemChanged = createEvent();
/** Types, statuses, priorities, fields, layouts or workflows changed. @type {ReturnType<typeof createEvent<void>>} */
export const workConfigChanged = createEvent();

/** Refreshes what shows types, statuses, priorities or fields after one changed. */
export function announceWorkConfigChange() {
  const refreshed = Promise.all(
    ['issue-config', 'layout', 'workflows', 'transitions', 'issue', 'issues'].map((k) => invalidate([k])),
  );
  workConfigChanged.publish();
  return refreshed;
}

/** Refreshes every list and view of work items. */
export function announceWorkItemChange() {
  invalidate(['issues']);
  workItemChanged.publish();
}
/**
 * Refreshes everything held about one work item.
 * @param {string} org
 * @param {string} key
 */
export function invalidateIssue(org, key) {
  for (const k of ['issue', 'transitions', 'comments', 'links', 'history']) invalidate([k, org, key]);
}
