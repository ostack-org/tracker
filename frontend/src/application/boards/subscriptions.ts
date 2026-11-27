// Boards show work items, so they refresh when those or their setup change.
import { workConfigChanged, workItemChanged } from '@/application/issues';

export function watchWorkItems() {
  workItemChanged.subscribe((qc) => {
    for (const k of ['cards', 'backlog']) qc.invalidateQueries({ queryKey: [k] });
  });
  workConfigChanged.subscribe((qc) => {
    for (const k of ['board', 'cards']) qc.invalidateQueries({ queryKey: [k] });
  });
}
