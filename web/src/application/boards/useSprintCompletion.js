// @ts-check
import { signal } from '@ostack/core/reactive/index.js';
import { invalidate, mutation } from '@ostack/core/query/index.js';
import { boardApi } from '@/infrastructure/api/boards/boardApi.js';
import { useSprints } from './queries.js';

/** @param {() => string} org @param {() => string} board @param {() => string | undefined} sprint */
export function useSprintCompletion(org, board, sprint) {
  const completing = signal(false);
  const moveTo = signal('backlog');
  const future = useSprints(org, board, 'future', completing);
  const complete = mutation({
    fn: () => boardApi.completeSprint(org(), /** @type {string} */ (sprint()), moveTo.peek()),
    onSuccess: () => {
      completing.set(false);
      invalidate(['cards']);
      invalidate(['backlog']);
      invalidate(['boards']); // the sidebar's sprint shortcuts
    },
  });
  return { completing, moveTo, future, complete };
}
