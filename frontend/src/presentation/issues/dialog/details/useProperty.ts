import { computed } from 'vue';
import { useDialog } from '../context';

/** What every property of the open item needs. */
export function useProperty() {
  const { work, goTo } = useDialog();
  return {
    work,
    goTo,
    issue: computed(() => work.item.value!),
    canEdit: computed(() => work.canEdit.value),
    update: (changes: Record<string, unknown>) => work.update.mutate(changes),
  };
}
