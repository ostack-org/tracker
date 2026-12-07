// @ts-check
import { latestAgent, mergeActivity } from '@/domain/issues/activity.js';
import { computed, signal, watch } from '@ostack/core/reactive/index.js';
import { issueApi } from '@/infrastructure/api/issues/issueApi.js';
import { useHistory } from './queries.js';

/**
 * @typedef {import('@/domain/issues/activity.js').ActivityTab} ActivityTab
 * @typedef {import('./useWorkItem.js').WorkItemContext} WorkItemContext
 */

/** @param {WorkItemContext} work */
export function useActivity(work) {
  const history = useHistory(work.org, work.key);
  const tab = signal(/** @type {ActivityTab} */ ('comments'));
  const body = signal('');
  const writing = signal(false);
  const add = work.command(() =>
    issueApi.addComment(work.org(), work.key(), body.peek().trim()).then(() => {
      body.set('');
      writing.set(false);
    }),
  );
  const remove = work.command(/** @param {string} id */ (id) => issueApi.removeComment(work.org(), work.key(), id));
  const submit = () => {
    if (body.peek().trim()) add.mutate();
  };
  const entries = computed(() => mergeActivity(tab(), work.queries.comments.data() ?? [], history.data() ?? []));
  /** The agent whose tab shows, once one has worked on the item. */
  const agent = computed(() => latestAgent(work.queries.comments.data() ?? [], history.data() ?? []));
  // The agent's tab shows only with something in it; without, back to comments.
  watch(agent, (a) => {
    if (!a && tab.peek() === 'agent') tab.set('comments');
  });
  return { tab, body, writing, add, remove, submit, entries, agent };
}
