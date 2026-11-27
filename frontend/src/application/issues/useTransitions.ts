// Moving an item through its workflow. The choices load when first asked for.
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { errorMessage } from '@/shared/domain/errors';
import type { Transition } from '@/domain/issues/types';
import { issueApi } from '@/infrastructure/api/issues/issueApi';
import { announceWorkItemChange, invalidateIssue } from './events';

export function useTransitions(
  item: { org: () => string; key: () => string; version: () => number | undefined },
  on: { error: (message: string) => void; changed: () => void },
) {
  const qc = useQueryClient();
  const opened = ref(false);
  const transitions = useQuery({
    queryKey: computed(() => ['transitions', item.org(), item.key()]),
    queryFn: () => issueApi.transitions(item.org(), item.key()),
    enabled: opened,
  });
  const move = useMutation({
    mutationFn: (t: Transition) =>
      issueApi.transition(item.org(), item.key(), t.id, item.version()),
    onError: (e) => on.error(errorMessage(e)),
    onSuccess: () => on.changed(),
    onSettled: () => {
      invalidateIssue(qc, item.org(), item.key());
      qc.invalidateQueries({ queryKey: ['issue'] });
      announceWorkItemChange(qc);
    },
  });
  return {
    transitions,
    move,
    load: () => {
      opened.value = true;
    },
  };
}
