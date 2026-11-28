// Moving an item through its workflow. The choices load when first asked for;
// a transition that needs a comment waits for one in `asking`.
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
    mutationFn: ({ transition, comment }: { transition: Transition; comment?: string }) =>
      issueApi.transition(item.org(), item.key(), transition.id, item.version(), comment),
    onError: (e) => on.error(errorMessage(e)),
    onSuccess: () => on.changed(),
    onSettled: () => {
      invalidateIssue(qc, item.org(), item.key());
      qc.invalidateQueries({ queryKey: ['issue'] });
      announceWorkItemChange(qc);
    },
  });
  const asking = ref<Transition | null>(null);
  /** Moves at once, or asks for the comment the transition requires first. */
  function take(t: Transition) {
    if (t.comment_required) asking.value = t;
    else move.mutate({ transition: t });
  }
  function answer(comment: string) {
    if (asking.value) move.mutate({ transition: asking.value, comment });
    asking.value = null;
  }
  return {
    transitions,
    move,
    asking,
    take,
    answer,
    load: () => {
      opened.value = true;
    },
  };
}
