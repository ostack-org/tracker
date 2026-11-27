// Starting a sprint, or editing its name and goal.
import { useMutation } from '@tanstack/vue-query';
import { reactive, ref } from 'vue';
import { errorMessage } from '@/shared/domain/errors';
import { sprintPeriod } from '@/domain/boards/sprint';
import type { Sprint } from '@/domain/boards/types';
import { boardApi } from '@/infrastructure/api/boards/boardApi';

export function useSprintForm(
  org: () => string,
  on: { saved: () => void; started: () => void; error: (message: string) => void },
) {
  const sprint = ref<Sprint | null>(null),
    editing = ref(false);
  const form = ref({ name: '', goal: '', weeks: 2 });
  function open(s: Sprint, edit = false) {
    sprint.value = s;
    editing.value = edit;
    form.value = { name: s.name, goal: s.goal ?? '', weeks: 2 };
  }
  const save = useMutation({
    mutationFn: async () => {
      const s = sprint.value!,
        f = form.value;
      if (f.name !== s.name || f.goal !== (s.goal ?? ''))
        await boardApi.updateSprint(org(), s.id, { name: f.name, goal: f.goal });
      if (editing.value) return;
      await boardApi.startSprint(org(), s.id, sprintPeriod(new Date(), f.weeks));
    },
    onSuccess: () => {
      const wasEdit = editing.value;
      sprint.value = null;
      on.saved();
      if (!wasEdit) on.started();
    },
    onError: (e) => on.error(errorMessage(e)),
  });
  return reactive({
    sprint,
    editing,
    form,
    save,
    open,
    close: () => {
      sprint.value = null;
    },
  });
}
