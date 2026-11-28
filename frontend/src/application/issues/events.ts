// What happens to work items, for the contexts that show them to react to.
import type { QueryClient } from '@tanstack/vue-query';
import { createEvent } from '@/shared/lib/event';

/** A work item was created, changed or removed. */
export const workItemChanged = createEvent<QueryClient>();
/** Types, statuses, priorities, fields, layouts or workflows changed. */
export const workConfigChanged = createEvent<QueryClient>();

/** Refreshes what shows types, statuses, priorities or fields after one changed. */
export function announceWorkConfigChange(qc: QueryClient) {
  const refreshed = Promise.all(
    ['issue-config', 'layout', 'workflows', 'transitions', 'issue', 'issues'].map((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    ),
  );
  workConfigChanged.publish(qc);
  return refreshed;
}

/** Refreshes every list and view of work items. */
export function announceWorkItemChange(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['issues'] });
  workItemChanged.publish(qc);
}
/** Refreshes everything held about one work item. */
export function invalidateIssue(qc: QueryClient, org: string, key: string) {
  for (const k of ['issue', 'transitions', 'comments', 'links', 'history'])
    qc.invalidateQueries({ queryKey: [k, org, key] });
}
