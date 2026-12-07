// @ts-check
// Projects count and show work items, so they refresh when those change.
import { invalidate } from '@ostack/core/query/index.js';
import { workItemChanged } from '@/application/issues/index.js';

export function watchWorkItems() {
  workItemChanged.subscribe(() => {
    for (const k of ['projects', 'project', 'project-items']) invalidate([k]);
  });
}
