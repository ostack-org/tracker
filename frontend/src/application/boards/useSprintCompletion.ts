import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { reactive, ref } from 'vue';
import { boardApi } from '@/infrastructure/api/boards/boardApi';
import { useSprints } from './queries';

export function useSprintCompletion(
  org: () => string,
  board: () => string,
  sprint: () => string | undefined,
) {
  const qc = useQueryClient();
  const completing = ref(false),
    moveTo = ref('backlog');
  const future = useSprints(org, board, 'future', completing);
  const complete = useMutation({
    mutationFn: () => boardApi.completeSprint(org(), sprint()!, moveTo.value),
    onSuccess: () => {
      completing.value = false;
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['backlog'] });
    },
  });
  return reactive({ completing, moveTo, future, complete });
}
