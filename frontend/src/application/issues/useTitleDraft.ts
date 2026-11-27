import { ref, watch } from 'vue';
import type { WorkItemContext } from './useWorkItem';

/** The title while it is being edited; a refresh doesn't overwrite typing. */
export function useTitleDraft(work: WorkItemContext) {
  // One instance per item, as for the description.
  const key = work.item.value!.key;
  const title = ref(''),
    editing = ref(false);
  let stored = '';
  watch(
    work.item,
    (v) => {
      if (v?.key !== key) return;
      stored = v.title;
      if (!editing.value) title.value = stored;
    },
    { immediate: true },
  );
  function save() {
    editing.value = false;
    const t = title.value.trim();
    if (t && t !== stored)
      work.save(key, { title: t }).then(
        () => work.refresh(key),
        (e) => work.fail(e, key),
      );
    else title.value = stored;
  }
  return { title, editing, save };
}
