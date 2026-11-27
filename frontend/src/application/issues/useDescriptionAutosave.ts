// The description saves itself: shortly after typing stops, and when you leave it.
// One instance belongs to one item, and its text is only ever saved to that item,
// so the component using it must be recreated when another item is shown.
import { onBeforeUnmount, ref, watch } from 'vue';
import type { SaveState } from '@/shared/ui';
import type { WorkItemContext } from './useWorkItem';

export function useDescriptionAutosave(work: WorkItemContext) {
  const key = work.item.value!.key;
  const description = ref(''),
    editing = ref(false);
  const state = ref<SaveState>('');
  let timer: ReturnType<typeof setTimeout> | undefined,
    stored = '',
    sent: string | null = null;

  watch(
    work.item,
    (v) => {
      if (v?.key !== key) return;
      stored = v.description ?? '';
      if (!editing.value && state.value !== 'saving' && state.value !== 'error') {
        description.value = stored;
        sent = null;
      }
    },
    { immediate: true },
  );
  watch(description, () => {
    clearTimeout(timer);
    if (editing.value) timer = setTimeout(save, 800);
  });

  async function save() {
    clearTimeout(timer);
    const v = description.value;
    if (v === (sent ?? stored)) return;
    sent = v;
    state.value = 'saving';
    try {
      await work.save(key, { description: v || null });
      work.error.value = '';
      if (sent === v) {
        state.value = 'saved';
        work.refresh(key);
      }
    } catch (e) {
      sent = null;
      state.value = 'error';
      work.fail(e, key);
    }
  }
  const focus = () => {
    editing.value = true;
  };
  const leave = () => {
    editing.value = false;
    save();
  };
  onBeforeUnmount(save);
  return { description, state, focus, leave };
}
