// @ts-check
// Inline create at the bottom of a backlog list: a work item in the board's space.
import { signal } from '@ostack/core/reactive/index.js';
import { mutation } from '@ostack/core/query/index.js';
import { createIssue } from '@/application/issues/index.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';

export const quickTypes = ['Task', 'Story', 'Bug'];

/**
 * @param {() => string} org
 * @param {() => string} space
 * @param {{ added: () => void, error: (e: unknown) => void }} on
 */
export function useQuickAdd(org, space, on) {
  /** The list being added to. */
  const list = signal(/** @type {string | null} */ (null));
  const title = signal('');
  const type = signal('Task');
  const create = mutation({
    fn: async (/** @type {string} */ to) => {
      const issue = await createIssue(org(), space(), { title: title.peek().trim(), type: type.peek() });
      if (to !== 'backlog') await boardApi.moveToSprint(org(), to, [issue.key]);
    },
    onSuccess: () => {
      title.set('');
      on.added();
    },
    onError: on.error,
  });
  return {
    list,
    title,
    type,
    /** @param {string} to */
    open: (to) => {
      list.set(to);
      title.set('');
    },
    close: () => list.set(null),
    leave: () => {
      if (!title.peek().trim()) list.set(null);
    },
    /** @param {string} to */
    submit: (to) => {
      if (title.peek().trim()) create.mutate(to);
    },
  };
}
