// @ts-check
// Boards show work items, so they refresh when those or their setup change.
import { invalidate } from '@ostack/core/query/index.js';
import { workConfigChanged, workItemChanged } from '@/application/issues/index.js';

export function watchWorkItems() {
  workItemChanged.subscribe(() => {
    for (const k of ['cards', 'backlog']) invalidate([k]);
  });
  workConfigChanged.subscribe(() => {
    for (const k of ['board', 'cards']) invalidate([k]);
  });
}
