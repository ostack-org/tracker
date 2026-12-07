// @ts-check
// The description saves itself: shortly after typing stops, and when you leave it.
// One instance belongs to one item, and its text is only ever saved to that item,
// so the component using it must be recreated when another item is shown.
import { onCleanup, signal, watch } from '@ostack/core/reactive/index.js';

/** @typedef {import('@ostack/ui/feedback/ui-save-state.js').SaveState} SaveState */

/** @param {import('./useWorkItem.js').WorkItemContext} work */
export function useDescriptionAutosave(work) {
  const key = /** @type {import('@/domain/issues/types.js').Issue} */ (work.item.peek()).key;
  const description = signal('');
  const editing = signal(false);
  const state = signal(/** @type {SaveState} */ (''));
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let stored = '';
  /** @type {string | null} */
  let sent = null;

  watch(
    work.item,
    (v) => {
      if (v?.key !== key) return;
      stored = v.description ?? '';
      if (!editing.peek() && state.peek() !== 'saving' && state.peek() !== 'error') {
        description.set(stored);
        sent = null;
      }
    },
    { immediate: true },
  );
  watch(description, () => {
    clearTimeout(timer);
    if (editing.peek()) timer = setTimeout(save, 800);
  });

  async function save() {
    clearTimeout(timer);
    const v = description.peek();
    if (v === (sent ?? stored)) return;
    sent = v;
    state.set('saving');
    try {
      await work.save(key, { description: v || null });
      work.error.set('');
      if (sent === v) {
        state.set('saved');
        work.refresh(key);
      }
    } catch (e) {
      sent = null;
      state.set('error');
      work.fail(e, key);
    }
  }
  const focus = () => editing.set(true);
  const leave = () => {
    editing.set(false);
    save();
  };
  onCleanup(save);
  return { description, state, focus, leave };
}
