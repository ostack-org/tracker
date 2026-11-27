// Inline create at the bottom of a backlog list: a work item in the board's space.
import { useMutation } from '@tanstack/vue-query';
import { reactive, ref } from 'vue';
import { createIssue } from '@/application/issues';
import { boardApi } from '@/infrastructure/api/boards/boardApi';

export const quickTypes = ['Task', 'Story', 'Bug'];

export function useQuickAdd(
  org: () => string,
  space: () => string,
  on: { added: () => void; error: (e: unknown) => void },
) {
  /** The list being added to. */
  const list = ref<string | null>(null);
  const title = ref(''),
    type = ref('Task');
  const create = useMutation({
    mutationFn: async (to: string) => {
      const issue = await createIssue(org(), space(), {
        title: title.value.trim(),
        type: type.value,
      });
      if (to !== 'backlog') await boardApi.moveToSprint(org(), to, [issue.key]);
    },
    onSuccess: () => {
      title.value = '';
      on.added();
    },
    onError: on.error,
  });
  return reactive({
    list,
    title,
    type,
    open: (to: string) => {
      list.value = to;
      title.value = '';
    },
    close: () => {
      list.value = null;
    },
    leave: () => {
      if (!title.value.trim()) list.value = null;
    },
    submit: (to: string) => {
      if (title.value.trim()) create.mutate(to);
    },
  });
}
