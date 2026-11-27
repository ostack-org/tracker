// What happens to work items, for the contexts that show them to react to.
import type { QueryClient } from '@tanstack/vue-query';
import { createEvent } from '@/shared/lib/event';

/** A work item was created, changed or removed. */
export const workItemChanged = createEvent<QueryClient>();
/** Types, statuses, priorities, fields or layouts changed. */
export const workConfigChanged = createEvent<QueryClient>();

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
