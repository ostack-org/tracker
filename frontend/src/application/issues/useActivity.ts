import { computed, ref, watch } from 'vue';
import { latestAgent, mergeActivity, type ActivityTab } from '@/domain/issues/activity';
import { issueApi } from '@/infrastructure/api/issues/issueApi';
import { useHistory } from './queries';
import type { WorkItemContext } from './useWorkItem';

export function useActivity(work: WorkItemContext) {
  const history = useHistory(work.org, work.key);
  const tab = ref<ActivityTab>('comments');
  const body = ref(''),
    writing = ref(false);
  const add = work.command(() =>
    issueApi.addComment(work.org(), work.key(), body.value.trim()).then(() => {
      body.value = '';
      writing.value = false;
    }),
  );
  const remove = work.command((id: string) => issueApi.removeComment(work.org(), work.key(), id));
  const submit = () => {
    if (body.value.trim()) add.mutate();
  };
  const entries = computed(() =>
    mergeActivity(tab.value, work.queries.comments.data.value ?? [], history.data.value ?? []),
  );
  /** The agent whose tab shows, once one has worked on the item. */
  const agent = computed(() =>
    latestAgent(work.queries.comments.data.value ?? [], history.data.value ?? []),
  );
  // The agent's tab shows only with something in it; without, back to comments.
  watch(agent, (a) => {
    if (!a && tab.value === 'agent') tab.value = 'comments';
  });
  return { tab, body, writing, add, remove, submit, entries, agent };
}
