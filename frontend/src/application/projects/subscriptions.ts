// Projects count and show work items, so they refresh when those change.
import { workItemChanged } from '@/application/issues';

export function watchWorkItems() {
  workItemChanged.subscribe((qc) => {
    for (const k of ['projects', 'project', 'project-items'])
      qc.invalidateQueries({ queryKey: [k] });
  });
}
