// @ts-check
import { signal, watch } from '@ostack/core/reactive/index.js';

/**
 * The title while it is being edited; a refresh doesn't overwrite typing.
 * @param {import('./useWorkItem.js').WorkItemContext} work
 */
export function useTitleDraft(work) {
  // One instance per item, as for the description.
  const key = /** @type {import('@/domain/issues/types.js').Issue} */ (work.item.peek()).key;
  const title = signal('');
  const editing = signal(false);
  let stored = '';
  watch(
    work.item,
    (v) => {
      if (v?.key !== key) return;
      stored = v.title;
      if (!editing.peek()) title.set(stored);
    },
    { immediate: true },
  );
  function save() {
    editing.set(false);
    const t = title.peek().trim();
    if (t && t !== stored)
      work.save(key, { title: t }).then(
        () => work.refresh(key),
        (e) => work.fail(e, key),
      );
    else title.set(stored);
  }
  return { title, editing, save };
}
