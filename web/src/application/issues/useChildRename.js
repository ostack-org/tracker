// @ts-check
// A child's summary edited in its row: Enter or leaving the field saves it, Esc
// keeps the old one. The state is here, not in the row, which is rebuilt when
// its item changes.
import { signal, watch } from '@ostack/core/reactive/index.js';

/** @param {import('./useWorkItem.js').WorkItemContext} work */
export function useChildRename(work) {
  /** The key of the child being renamed, if any. */
  const editing = signal('');
  const draft = signal('');
  let stored = '';
  const cancel = () => editing.set('');
  /** @param {import('@/domain/issues/types.js').IssueSummary} child */
  function start(child) {
    stored = child.title;
    draft.set(child.title);
    editing.set(child.key);
  }
  function save() {
    const key = editing.peek();
    if (!key) return;
    cancel();
    const title = draft.peek().trim();
    if (!title || title === stored) return;
    work.save(key, { title }).then(
      // The child's own data, then the open item, which lists it.
      () => (work.refresh(key), work.refresh()),
      (e) => work.fail(e, key),
    );
  }
  watch(work.key, cancel);
  return { editing, draft, start, save, cancel };
}
